package com.joe.his.service;

import com.joe.his.entity.BaseEntity;
import com.joe.his.entity.ot.OtProcedure;
import com.joe.his.entity.ot.OtSchedule;
import com.joe.his.entity.ot.OtSurgeryRequest;
import com.joe.his.repository.ot.OtProcedureRepository;
import com.joe.his.repository.ot.OtScheduleRepository;
import com.joe.his.repository.ot.OtSurgeryRequestRepository;
import com.joe.his.util.ApiException;
import com.joe.his.util.HisClock;
import com.joe.his.util.People;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Duration;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.LocalTime;
import java.time.format.DateTimeFormatter;
import java.time.format.DateTimeParseException;
import java.util.*;
import java.util.stream.Collectors;
import java.util.stream.Stream;

/** The rooms of the theatre. An operation has its room from the start until the room is clean again, so several fit into one day. */
@Service
@RequiredArgsConstructor
public class TheatreRooms {

    public record Room(String id, String name) {}

    public static final List<Room> ROOMS = List.of(
            new Room("OT-1", "General surgery"),
            new Room("OT-2", "Orthopaedics"),
            new Room("OT-3", "Neurosurgery"),
            new Room("OT-4", "Heart surgery"),
            new Room("OT-5", "Gynaecology"),
            new Room("OT-6", "ENT and eye surgery"),
            new Room("OT-7", "Paediatric surgery"),
            new Room("OT-8", "Urology"),
            new Room("OT-9", "Emergency and trauma"),
            new Room("OT-10", "Minor operations"));

    /** What an old plan without a length is taken for. */
    private static final int USUAL = 120;
    private static final int SHORTEST = 5, LONGEST = 24 * 60;
    private static final Set<String> GIVEN_UP = Set.of("CANCELLED", "POSTPONED");

    private final OtScheduleRepository plans;
    private final OtProcedureRepository operations;
    private final OtSurgeryRequestRepository requests;
    private final Locks locks;
    private final HospitalRules rules;

    /** Minutes for cleaning a room and laying out the next instruments. */
    public int cleaning() { return rules.get().getCleaningMinutes(); }

    /** One operation in its room. The next one can start at free. state: PLANNED, RUNNING or DONE; the times of the last two are the real ones. */
    public record Use(Long id, Long admissionId, String room, LocalDateTime start, LocalDateTime end, LocalDateTime free, String state,
                      String patient, String mrn, String operation, String surgeon, String anaesthetist, List<String> team) {

        /** Whether the operations themselves overlap. */
        boolean during(LocalDateTime from, LocalDateTime to) { return start.isBefore(to) && from.isBefore(end); }

        /** Whether the room is taken for a part of this time; it has to be clean before the next operation as well. */
        boolean takes(String wanted, LocalDateTime from, LocalDateTime to) { return wanted.equals(room) && start.isBefore(to.plus(Duration.between(end, free))) && from.isBefore(free); }
    }

    // ── Who is where ──

    /** What takes a room on these days, also when it began on the day before. */
    @Transactional(readOnly = true)
    public List<Use> uses(LocalDate from, LocalDate to) {
        LocalDateTime begin = from.atStartOfDay(), end = to.plusDays(1).atStartOfDay(), now = HisClock.now();
        // A long operation reaches into the next day, and one can also have started on another day than planned
        List<OtSchedule> near = plans.findByScheduledDateBetweenOrderById(from.minusDays(2), to.plusDays(2)).stream().filter(p -> open(p) && start(p) != null).toList();
        if (near.isEmpty()) return List.of();
        List<Long> stays = near.stream().map(p -> p.getAdmission().getId()).distinct().toList();
        Map<Long, OtProcedure> real = real(stays);
        int cleaning = cleaning();
        Map<Long, List<OtSurgeryRequest>> asked = requests.findByAdmissionIdInOrderById(stays).stream().filter(r -> !"CANCELLED".equals(r.getStatus())).collect(Collectors.groupingBy(r -> r.getAdmission().getId()));
        return near.stream()
                // Somebody who has left the hospital needs no room any more
                .filter(p -> real.containsKey(p.getId()) || p.getAdmission().isInHouse() || start(p).isBefore(now))
                .map(p -> use(p, real.get(p.getId()), request(asked.get(p.getAdmission().getId()), p), now, cleaning))
                .filter(u -> u.start().isBefore(end) && begin.isBefore(u.free()))
                .sorted(Comparator.comparing(Use::start)).toList();
    }

    private static Use use(OtSchedule plan, OtProcedure real, OtSurgeryRequest request, LocalDateTime now, int cleaning) {
        LocalDateTime start = real == null ? start(plan) : real.getStartTime(), end = start.plusMinutes(minutes(plan));
        // An operation that nobody has ended in the record counts as running for one day
        boolean running = real != null && real.getEndTime() == null && start.isAfter(now.minusDays(1));
        if (real != null && real.getEndTime() != null) end = real.getEndTime().isBefore(start) ? start : real.getEndTime();
        else if (running && end.isBefore(now)) end = now;
        return new Use(plan.getId(), plan.getAdmission().getId(), plan.getOtRoom(), start, end, end.plusMinutes(cleaning), real == null ? "PLANNED" : running ? "RUNNING" : "DONE",
                People.name(plan.getAdmission().getPatient()), plan.getAdmission().getPatient() == null ? null : plan.getAdmission().getPatient().getMrn(),
                request == null ? null : request.getProposedProcedure(), plan.getSurgeonName(), plan.getAnesthesiologistName(), team(plan));
    }

    /** The operations that have started, by the id of their plan. Each belongs to the plan of the same stay that was meant for the nearest time. */
    private Map<Long, OtProcedure> real(Collection<Long> stays) {
        Map<Long, List<OtSchedule>> planned = plans.findByAdmissionIdInOrderById(stays).stream().filter(p -> open(p) && start(p) != null).collect(Collectors.groupingBy(p -> p.getAdmission().getId()));
        Map<Long, OtProcedure> real = new HashMap<>();
        Map<Long, Duration> apart = new HashMap<>();
        for (OtProcedure o : operations.findByAdmissionIdInAndStartTimeIsNotNullOrderById(stays)) {
            planned.getOrDefault(o.getAdmission().getId(), List.of()).stream().filter(p -> !created(p).isAfter(created(o)))
                    .min(Comparator.comparing(p -> apart(p, o))).ifPresent(p -> {
                        if (apart.containsKey(p.getId()) && apart.get(p.getId()).compareTo(apart(p, o)) <= 0) return;
                        apart.put(p.getId(), apart(p, o));
                        real.put(p.getId(), o);
                    });
        }
        return real;
    }

    private static Duration apart(OtSchedule plan, OtProcedure operation) { return Duration.between(start(plan), operation.getStartTime()).abs(); }

    // ── Planning ──

    /**
     * Saves a new or changed plan if the room is free, and the patient is not planned elsewhere at the same time.
     * Every operation has its own request and one plan. A second plan moves the operation.
     *
     * @param replaces the earlier plan of this operation that the new one takes the place of
     * @param sure     the user knows that somebody of the team is planned in another room at the same time
     */
    @Transactional
    public OtSchedule save(OtSchedule plan, Long replaces, boolean sure) {
        locks.theatre();
        OtSchedule old = plan.getId() == null ? null : plans.findById(plan.getId()).orElseThrow(() -> ApiException.notFound("Plan"));
        if (!open(plan)) {
            if (old != null) mustBeAhead(old);
            return plans.save(plan);
        }
        LocalDateTime start = start(plan);
        Integer minutes = plan.getEstimatedDurationMinutes();
        if (plan.getScheduledDate() == null) throw ApiException.badRequest("Choose the day of the operation");
        if (start == null) throw ApiException.badRequest("Enter the time of the operation");
        if (minutes == null || minutes < SHORTEST || minutes > LONGEST) throw ApiException.badRequest("Enter how long the operation will take: " + SHORTEST + " to " + LONGEST + " minutes");
        if (plan.getOtRoom() == null || plan.getOtRoom().isBlank()) throw ApiException.badRequest("Choose a room");

        boolean moved = old == null || !open(old) || !start.equals(start(old)) || !minutes.equals(old.getEstimatedDurationMinutes()) || !plan.getOtRoom().equals(old.getOtRoom());
        if (!moved && team(plan).equals(team(old))) return plans.save(plan);
        if (moved && ROOMS.stream().noneMatch(r -> r.id().equals(plan.getOtRoom())) && (old == null || !plan.getOtRoom().equals(old.getOtRoom()))) throw ApiException.badRequest("The theatre has no room " + plan.getOtRoom());
        if (moved && !plan.getAdmission().isInHouse()) throw ApiException.conflict("The patient is no longer in the hospital");
        OtSchedule before = old == null ? earlier(plan.getAdmission().getId()) : null;
        if (before != null && !before.getId().equals(replaces))
            throw ApiException.question("moves", "This operation is planned already: " + when(start(before)) + " in " + before.getOtRoom() + ".", Map.of("plan", before.getId()));

        LocalDateTime end = start.plusMinutes(minutes);
        List<Use> others = uses(start.toLocalDate(), end.plusMinutes(cleaning()).toLocalDate()).stream()
                .filter(u -> !u.id().equals(plan.getId()) && (before == null || !u.id().equals(before.getId()))).toList();
        if (moved) hasRoom(plan, others, start, end);
        if (!sure) hasTime(team(plan), others, start, end);

        if (before != null) giveUp(before, "Replaced by the plan for " + when(start) + " in " + plan.getOtRoom());
        return plans.save(plan);
    }

    private static void hasRoom(OtSchedule plan, List<Use> others, LocalDateTime start, LocalDateTime end) {
        others.stream().filter(u -> u.admissionId().equals(plan.getAdmission().getId()) && u.during(start, end)).findFirst().ifPresent(u -> {
            throw ApiException.conflict("The patient is planned at this time already: " + between(u.start(), u.end()) + " in " + u.room() + ". Change that plan or cancel it first.");
        });
        others.stream().filter(u -> u.takes(plan.getOtRoom(), start, end)).findFirst().ifPresent(u -> {
            // The first moment at which this operation fits into the same room
            LocalDateTime next = start;
            for (Use x : others) if (x.takes(plan.getOtRoom(), next, next.plusMinutes(plan.getEstimatedDurationMinutes()))) next = x.free();
            throw ApiException.conflict(plan.getOtRoom() + " is taken " + between(u.start(), u.free()) + " for " + u.patient() + ". It is free for this operation from "
                    + (next.toLocalDate().equals(start.toLocalDate()) ? clock(next) : when(next)) + ".");
        });
    }

    /** Asks when somebody of the team would be in two rooms. That can be meant: one anaesthetist may look after two rooms. */
    private static void hasTime(List<String> team, List<Use> others, LocalDateTime start, LocalDateTime end) {
        List<String> twice = new ArrayList<>();
        for (Use u : others) {
            if (!u.during(start, end)) continue;
            Set<String> there = u.team().stream().map(TheatreRooms::key).collect(Collectors.toSet());
            team.stream().filter(name -> there.contains(key(name))).forEach(name -> twice.add(name + " is planned in " + u.room() + " " + between(u.start(), u.end()) + "."));
        }
        if (!twice.isEmpty()) throw ApiException.question("team", String.join(" ", twice), Map.of());
    }

    /** The plan that the operation asked for last has already, or null. */
    private OtSchedule earlier(Long stay) {
        List<OtSurgeryRequest> asked = requests.findByAdmissionIdInOrderById(List.of(stay)), wanted = asked.stream().filter(r -> !"CANCELLED".equals(r.getStatus())).toList();
        if (wanted.isEmpty()) throw ApiException.conflict(asked.isEmpty() ? "Save the request for the operation first" : "The operation was cancelled. Save a new request first");
        OtSurgeryRequest last = wanted.stream().max(Comparator.comparing(TheatreRooms::created)).get();
        if ("COMPLETED".equals(last.getStatus())) throw ApiException.conflict("The operation is over. Save a new request for the next one first");
        if ("IN_PROGRESS".equals(last.getStatus())) throw ApiException.conflict("The operation has started already. Save a new request for the next one first");
        return plansFor(last, wanted).max(Comparator.comparing(TheatreRooms::created)).orElse(null);
    }

    /** What is planned for this request and has not started yet. asked: all requests of the stay that count. */
    private Stream<OtSchedule> plansFor(OtSurgeryRequest request, List<OtSurgeryRequest> asked) {
        List<Long> stay = List.of(request.getAdmission().getId());
        Map<Long, OtProcedure> real = real(stay);
        return plans.findByAdmissionIdInOrderById(stay).stream().filter(p -> open(p) && !real.containsKey(p.getId()))
                .filter(p -> { OtSurgeryRequest own = request(asked, p); return own != null && own.getId().equals(request.getId()); });
    }

    /** An operation that is cancelled gives its room back. */
    @Transactional
    public void release(OtSurgeryRequest request) {
        locks.theatre();
        List<OtSurgeryRequest> asked = requests.findByAdmissionIdInOrderById(List.of(request.getAdmission().getId())).stream().filter(r -> !"CANCELLED".equals(r.getStatus()) || r.getId().equals(request.getId())).toList();
        plansFor(request, asked).toList().forEach(p -> giveUp(p, "The operation was cancelled"));
    }

    /** Takes a plan away that was a mistake. */
    @Transactional
    public void delete(Long id) {
        locks.theatre();
        OtSchedule plan = plans.findById(id).orElseThrow(() -> ApiException.notFound("Plan"));
        mustBeAhead(plan);
        plans.delete(plan);
    }

    /** The plan of an operation that has started stays: it says in which room it was, and when. */
    private void mustBeAhead(OtSchedule plan) {
        if (open(plan) && start(plan) != null && real(List.of(plan.getAdmission().getId())).containsKey(plan.getId())) throw ApiException.conflict("The operation has started already, so its plan stays in the record");
    }

    private void giveUp(OtSchedule plan, String why) {
        plan.setStatus("CANCELLED");
        plan.setRemarks(Stream.of(plan.getRemarks(), why).filter(t -> t != null && !t.isBlank()).collect(Collectors.joining("\n")));
        plans.save(plan);
    }

    // ── Reading a plan ──

    private static boolean open(OtSchedule plan) { return plan.getStatus() == null || !GIVEN_UP.contains(plan.getStatus()); }

    /** The newest request that was there when the plan was made. */
    private static OtSurgeryRequest request(List<OtSurgeryRequest> asked, OtSchedule plan) {
        return asked == null ? null : asked.stream().filter(r -> !created(r).isAfter(created(plan))).max(Comparator.comparing(TheatreRooms::created)).orElse(null);
    }

    private static LocalDateTime start(OtSchedule plan) {
        if (plan.getScheduledDate() == null || plan.getScheduledTime() == null) return null;
        try { return plan.getScheduledDate().atTime(LocalTime.parse(plan.getScheduledTime())); } catch (DateTimeParseException e) { return null; }
    }

    private static int minutes(OtSchedule plan) { return plan.getEstimatedDurationMinutes() == null || plan.getEstimatedDurationMinutes() <= 0 ? USUAL : plan.getEstimatedDurationMinutes(); }

    private static LocalDateTime created(BaseEntity record) { return record.getCreatedDate() == null ? LocalDateTime.MIN : record.getCreatedDate(); }

    private static List<String> team(OtSchedule plan) {
        return Stream.of(plan.getSurgeonName(), plan.getAnesthesiologistName(), plan.getScrubNurse(), plan.getCirculatingNurse()).filter(n -> n != null && !n.isBlank()).map(String::trim).distinct().toList();
    }

    private static String key(String name) { return name.toLowerCase(Locale.ROOT).replaceAll("\\s+", " "); }

    // ── Words ──

    private static String clock(LocalDateTime time) { return time.format(DateTimeFormatter.ofPattern("HH:mm")); }

    private static String when(LocalDateTime time) { return time.format(DateTimeFormatter.ofPattern("dd MMM, HH:mm", Locale.ENGLISH)); }

    private static String between(LocalDateTime from, LocalDateTime to) {
        boolean oneDay = from.toLocalDate().equals(to.toLocalDate());
        return "from " + (oneDay ? clock(from) : when(from)) + " to " + (oneDay ? clock(to) : when(to));
    }
}
