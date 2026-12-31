package com.joe.his.service.reports;

import com.joe.his.entity.adt.Admission;
import com.joe.his.entity.appointment.Appointment;
import com.joe.his.entity.clinical.Consultation;
import com.joe.his.entity.common.HospitalSettings;
import com.joe.his.entity.emergency.EmergencyVisit;
import com.joe.his.entity.master.Bed;
import com.joe.his.entity.master.Department;
import com.joe.his.entity.master.Ward;
import com.joe.his.entity.ot.OtAnesthesia;
import com.joe.his.entity.ot.OtProcedure;
import com.joe.his.entity.ot.OtSchedule;
import com.joe.his.entity.patient.Patient;
import com.joe.his.repository.*;
import com.joe.his.repository.emergency.EmergencyVisitRepository;
import com.joe.his.repository.ot.*;
import com.joe.his.service.HospitalRules;
import com.joe.his.service.TheatreRooms;
import com.joe.his.service.emergency.Pathways;
import com.joe.his.service.reports.Report.Form;
import com.joe.his.service.reports.Report.Type;
import com.joe.his.util.HisClock;
import com.joe.his.util.People;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;

import java.time.*;
import java.time.temporal.ChronoUnit;
import java.util.*;
import java.util.function.Function;
import java.util.function.Predicate;
import java.util.stream.Collectors;
import java.util.stream.IntStream;

import static com.joe.his.service.reports.Maths.*;
import static com.joe.his.service.reports.Report.*;

/** The patients: clinics, wards, emergency and theatre. */
@Component
@RequiredArgsConstructor
class CareReports {

    private static final Set<Appointment.Status> CAME = Set.of(Appointment.Status.CHECKED_IN, Appointment.Status.IN_PROGRESS, Appointment.Status.COMPLETED);
    /** Operations count as on time up to so many minutes after the plan. */
    private static final int ON_TIME = 15;
    private static final int[] AGES = {0, 15, 30, 45, 60, 75};
    private static final Map<String, String> HOW = names("WALKED", "Walked in", "VEHICLE", "Private vehicle", "AMBULANCE", "Ambulance", "POLICE", "Police", "REFERRED", "Sent by a doctor");
    private static final Map<String, String> ENDS = names("HOME", "Went home", "ADMITTED", "Admitted", "TRANSFERRED", "Sent to another hospital", "LEFT", "Left before a doctor came", "AGAINST_ADVICE", "Left against advice", "DIED", "Died", "BROUGHT_DEAD", "Brought dead");
    private static final Map<String, String> LEAVES = names("REGULAR", "Went home", "RECOVERED", "Went home", "TRANSFERRED", "Sent to another hospital", "AGAINST_MEDICAL_ADVICE", "Left against advice", "ABSCONDED", "Left without telling", "EXPIRED", "Died");
    private static final Map<String, String> ANAESTHESIA = names("GENERAL", "General", "SPINAL", "Spinal", "EPIDURAL", "Epidural", "REGIONAL", "Regional", "LOCAL", "Local", "COMBINED", "Combined", "SEDATION", "Sedation");

    private final AppointmentRepository appointmentRepo;
    private final ConsultationRepository consultationRepo;
    private final AdmissionRepository admissionRepo;
    private final BedRepository bedRepo;
    private final EmergencyVisitRepository emergencyRepo;
    private final OtProcedureRepository operationRepo;
    private final OtScheduleRepository planRepo;
    private final OtAnesthesiaRepository anaesthesiaRepo;
    private final TheatreRooms theatre;
    private final HospitalRules rules;

    // ── Overview ──────────────────────────────────────────────────────────────

    Report overview(Span s, Long department) {
        Figures now = figures(s, department), then = figures(s.before(), department);
        Report out = new Report()
                .figure("Outpatient visits", now.visits.size(), Type.NUMBER, then.visits.size(), "UP", null)
                .figure("Emergency visits", now.emergencies.size(), Type.NUMBER, then.emergencies.size(), null, null)
                .figure("Admissions", now.admitted.size(), Type.NUMBER, then.admitted.size(), "UP", null)
                .figure("Operations", now.operations.size(), Type.NUMBER, then.operations.size(), "UP", null)
                .figure("Beds in use", now.occupancy(), Type.PERCENT, then.occupancy(), null, "Average of all nights")
                .figure("Average stay", average(now.stays()), Type.DAYS, average(then.stays()), "DOWN", "Of patients who left")
                .figure("Discharges", now.left.size(), Type.NUMBER, then.left.size(), null, null)
                .figure("Deaths", now.deaths(), Type.NUMBER, then.deaths(), "DOWN", "Without patients brought dead");
        out.wide("Patients", "Everybody who came to a clinic or to the emergency, and everybody who got a bed.", Form.LINES, columns(of("Date", s.step()), number("Outpatients"), number("Emergency"), number("Admissions")),
                s.along(now.visits.stream().map(Appointment::getAppointmentDate).toList(), now.emergencies.stream().map(v -> v.getArrivedAt().toLocalDate()).toList(), now.admitted.stream().map(a -> a.getAdmissionDate().toLocalDate()).toList()));

        Map<String, List<Appointment>> visits = groups(now.visits, a -> name(department(a)));
        Map<String, List<Admission>> stays = groups(now.admitted, a -> name(department(a))), left = groups(now.left, a -> name(department(a)));
        Map<String, List<OtProcedure>> operations = groups(now.operations, o -> name(department(o.getAdmission())));
        List<List<Object>> rows = java.util.stream.Stream.of(visits, stays, left, operations).flatMap(m -> m.keySet().stream()).distinct()
                .map(d -> row(d, size(visits, d), size(stays, d), size(left, d), average(days(left.getOrDefault(d, List.of()))), size(operations, d)))
                .sorted(Comparator.comparing((List<Object> r) -> (long) r.get(1) + (long) r.get(2)).reversed()).toList();
        out.wide("Departments", "The department of the visit, or of the doctor when the visit names none.", Form.TABLE, columns(text("Department"), number("Outpatients"), number("Admissions"), number("Discharges"), of("Average stay", Type.DAYS), number("Operations")), rows);

        List<Patient> people = java.util.stream.Stream.of(now.visits.stream().map(Appointment::getPatient), now.emergencies.stream().map(EmergencyVisit::getPatient), now.admitted.stream().map(Admission::getPatient)).flatMap(x -> x)
                .collect(Collectors.toMap(Patient::getId, p -> p, (a, b) -> a)).values().stream().toList();
        out.block("Age", "Each patient is counted once.", Form.BARS, columns(text("Years"), number("Patients"), number("Women"), number("Men")), ages(people));
        out.block("Where they live", "The town in the record of the patient.", Form.BARS, columns(text("Town"), number("Patients")), top(people, Patient::getCity, TOP));
        return out;
    }

    private static List<List<Object>> ages(List<Patient> people) {
        List<List<Object>> rows = new ArrayList<>();
        for (int i = 0; i < AGES.length; i++) {
            int from = AGES[i], to = i + 1 < AGES.length ? AGES[i + 1] - 1 : 200;
            List<Patient> group = people.stream().filter(p -> { int age = Period.between(p.getDateOfBirth(), HisClock.today()).getYears(); return age >= from && age <= to; }).toList();
            rows.add(row(to == 200 ? from + " and older" : from + " to " + to, (long) group.size(), count(group, p -> "FEMALE".equals(p.getGender())), count(group, p -> "MALE".equals(p.getGender()))));
        }
        return rows;
    }

    /** What happened in a period, for the whole hospital or one department. */
    private record Figures(Span span, List<Appointment> visits, List<EmergencyVisit> emergencies, List<Admission> admitted, List<Admission> left, List<OtProcedure> operations, long nights, long beds) {
        Double occupancy() { return percent(nights, beds * span.days()); }
        List<Long> stays() { return days(left); }
        long deaths() { return count(left, a -> "EXPIRED".equals(a.getDischargeType())) + count(emergencies, v -> "DIED".equals(v.getOutcome())); }
    }

    private Figures figures(Span s, Long department) {
        List<Admission> all = stays(department);
        // The emergency belongs to no other department
        return new Figures(s, visits(s, department).stream().filter(a -> CAME.contains(a.getStatus())).toList(), department == null ? emergencies(s) : List.of(), all.stream().filter(a -> s.has(a.getAdmissionDate())).toList(),
                all.stream().filter(a -> s.has(a.getDischargeDate())).toList(), operations(s, department), nights(all, s), department == null ? bedRepo.count() : 0);
    }

    // ── Outpatients ───────────────────────────────────────────────────────────

    Report outpatients(Span s, Long department) {
        List<Appointment> booked = visits(s, department), before = visits(s.before(), department), came = booked.stream().filter(a -> CAME.contains(a.getStatus())).toList(), cameBefore = before.stream().filter(a -> CAME.contains(a.getStatus())).toList();
        Map<Long, Consultation> notes = notes(s), notesBefore = notes(s.before());
        Set<Long> known = new HashSet<>();
        appointmentRepo.findByDateBetween(LocalDate.of(2000, 1, 1), s.from().minusDays(1)).stream().filter(a -> CAME.contains(a.getStatus())).forEach(a -> known.add(a.getPatient().getId()));
        long fresh = came.stream().map(a -> a.getPatient().getId()).distinct().filter(p -> !known.contains(p)).count(), people = came.stream().map(a -> a.getPatient().getId()).distinct().count();
        Report out = new Report()
                .figure("Visits", came.size(), Type.NUMBER, cameBefore.size(), "UP", null)
                .figure("New patients", percent(fresh, people), Type.PERCENT, null, null, fresh + " of " + people + " never came to a clinic before")
                .figure("Did not come", percent(count(booked, CareReports::missed), booked.size()), Type.PERCENT, percent(count(before, CareReports::missed), before.size()), "DOWN", "Of all who had an appointment")
                .figure("Cancelled", percent(count(booked, a -> a.getStatus() == Appointment.Status.CANCELLED), booked.size()), Type.PERCENT, percent(count(before, a -> a.getStatus() == Appointment.Status.CANCELLED), before.size()), "DOWN", null)
                .figure("Arrival to doctor's notes", median(wait(came, notes)), Type.MINUTES, median(wait(cameBefore, notesBefore)), "DOWN", "Half of the patients wait less")
                .figure("Visits that led to a bed", count(came, a -> a.getOutcome() == Appointment.Outcome.ADMITTED_TO_IPD), Type.NUMBER, count(cameBefore, a -> a.getOutcome() == Appointment.Outcome.ADMITTED_TO_IPD), null, null);
        out.wide("Visits", "Patients who came. Those who did not come are counted beside them.", Form.LINES, columns(of("Date", s.step()), number("Came"), number("Did not come")),
                s.along(came.stream().map(Appointment::getAppointmentDate).toList(), booked.stream().filter(CareReports::missed).map(Appointment::getAppointmentDate).toList()));
        Map<String, List<Appointment>> byDepartment = groups(booked, a -> name(department(a)));
        out.block("Departments", null, Form.BARS, columns(text("Department"), number("Visits"), of("Did not come", Type.PERCENT)), rank(byDepartment, list -> row(count(list, CareReports::came), percent(count(list, CareReports::missed), list.size()))));
        out.block("Doctors", "Visits for each day on which the doctor had a clinic.", Form.TABLE, columns(text("Doctor"), text("Department"), number("Visits"), of("For each clinic day", Type.DECIMAL)),
                rank(groups(booked, a -> People.name(a.getDoctor())), list -> {
                    long seen = count(list, CareReports::came), days = list.stream().filter(CareReports::came).map(Appointment::getAppointmentDate).distinct().count();
                    return row(name(department(list.get(0))), seen, days == 0 ? null : seen * 1.0 / days);
                }, 2));
        out.block("Time of arrival", "The hour in which the patients came.", Form.COLUMNS, columns(text("Hour"), number("Patients")), hours(came.stream().map(Appointment::getArrivalTime).filter(Objects::nonNull).map(LocalTime::getHour).toList()));
        out.block("Most frequent diagnoses", "As the doctors wrote them.", Form.BARS, columns(text("Diagnosis"), number("Patients")),
                top(notes.values().stream().filter(c -> department == null || c.getDoctor() != null && is(c.getDoctor().getDepartment(), department)).toList(), Consultation::getDiagnosisDescription, TOP));
        return out;
    }

    private static boolean came(Appointment a) { return CAME.contains(a.getStatus()); }

    private static boolean missed(Appointment a) { return a.getStatus() == Appointment.Status.NO_SHOW; }

    private Map<Long, Consultation> notes(Span s) {
        return consultationRepo.findByConsultedAtBetweenOrderById(s.start(), s.end()).stream().filter(c -> c.getAppointment() != null).collect(Collectors.toMap(c -> c.getAppointment().getId(), c -> c, (a, b) -> a, LinkedHashMap::new));
    }

    private static List<Long> wait(List<Appointment> came, Map<Long, Consultation> notes) {
        return came.stream().filter(a -> a.getArrivalTime() != null && notes.containsKey(a.getId())).flatMap(a -> minutes(a.getAppointmentDate().atTime(a.getArrivalTime()), notes.get(a.getId()).getConsultedAt()).stream()).filter(m -> m < 24 * 60).toList();
    }

    // ── Inpatients ────────────────────────────────────────────────────────────

    Report inpatients(Span s, Long department) {
        List<Admission> all = stays(department);
        List<Admission> in = all.stream().filter(a -> s.has(a.getAdmissionDate())).toList(), left = all.stream().filter(a -> s.has(a.getDischargeDate())).toList(), inBefore = all.stream().filter(a -> s.before().has(a.getAdmissionDate())).toList(), leftBefore = all.stream().filter(a -> s.before().has(a.getDischargeDate())).toList();
        List<Bed> beds = bedRepo.findAll();
        Report out = new Report()
                .figure("Admissions", in.size(), Type.NUMBER, inBefore.size(), "UP", null)
                .figure("Discharges", left.size(), Type.NUMBER, leftBefore.size(), null, null)
                .figure("Average stay", average(days(left)), Type.DAYS, average(days(leftBefore)), "DOWN", "Of patients who left")
                .figure("Beds in use", department != null ? null : percent(nights(all, s), beds.size() * s.days()), Type.PERCENT, department != null ? null : percent(nights(all, s.before()), beds.size() * s.days()), null, department != null ? "Only for the whole hospital" : "Average of all nights")
                .figure("Deaths", count(left, a -> "EXPIRED".equals(a.getDischargeType())), Type.NUMBER, count(leftBefore, a -> "EXPIRED".equals(a.getDischargeType())), "DOWN", null)
                .figure("Back within 30 days", back(all, left), Type.NUMBER, back(all, leftBefore), "DOWN", "Admitted again after going home");
        out.wide("Beds in use", "Patients in the hospital at midnight" + (s.step() == Type.DAY ? "." : ", on average.") + (department == null ? " There are " + beds.size() + " beds." : ""), Form.COLUMNS, columns(of("Date", s.step()), number("Patients")), s.averages(day -> inHouse(all, day)));
        if (department == null) {
            Map<Long, List<Bed>> byWard = beds.stream().filter(b -> b.getWard() != null).collect(Collectors.groupingBy(b -> b.getWard().getId(), TreeMap::new, Collectors.toList()));
            out.wide("Wards", "A stay counts for the ward where the patient was last. Tonight counts as well.", Form.TABLE, columns(text("Ward"), number("Beds"), number("Nights"), of("Beds in use", Type.PERCENT), number("Admissions"), of("Average stay", Type.DAYS)), byWard.values().stream().map(list -> {
                Ward ward = list.get(0).getWard();
                List<Admission> here = all.stream().filter(a -> a.getWard() != null && a.getWard().getId().equals(ward.getId())).toList();
                long nights = nights(here, s);
                return row(ward.getWardName(), (long) list.size(), nights, percent(nights, list.size() * s.days()), count(here, a -> s.has(a.getAdmissionDate())), average(days(here.stream().filter(a -> s.has(a.getDischargeDate())).toList())));
            }).toList());
        }
        out.block("Departments", null, Form.BARS, columns(text("Department"), number("Admissions"), of("Average stay", Type.DAYS)), rank(groups(in, a -> name(department(a))), list -> row((long) list.size(), average(days(list.stream().filter(a -> a.getDischargeDate() != null).toList())))));
        out.block("How they came", "The kind of admission.", Form.BARS, columns(text("Kind"), number("Admissions")), top(in, a -> Objects.requireNonNullElse(a.getAdmissionType(), "Not recorded"), TOP));
        out.block("How they left", null, Form.BARS, columns(text("Kind"), number("Patients")), top(left, a -> LEAVES.getOrDefault(String.valueOf(a.getDischargeType()).toUpperCase(Locale.ROOT), a.getDischargeType() == null ? "Went home" : a.getDischargeType()), TOP));
        out.block("Who pays", "As written at the admission.", Form.BARS, columns(text("Payer"), number("Admissions")), top(in, a -> Objects.requireNonNullElse(a.getPayer(), "Not recorded"), TOP));
        out.wide("Most frequent reasons", "The final diagnosis, or the reason of the admission while the patient is here.", Form.BARS, columns(text("Diagnosis"), number("Patients")), top(in, a -> a.getFinalDiagnosis() != null ? a.getFinalDiagnosis() : a.getAdmissionReason(), TOP));
        return out;
    }

    /** Patients in a bed at midnight after this day; today it is everybody who is here now. */
    private static long inHouse(List<Admission> all, LocalDate day) {
        return count(all, a -> !a.getAdmissionDate().toLocalDate().isAfter(day) && (a.getDischargeDate() == null ? a.isInHouse() : a.getDischargeDate().toLocalDate().isAfter(day)));
    }

    private static long nights(List<Admission> all, Span s) { return s.from().datesUntil(s.to().plusDays(1)).mapToLong(day -> inHouse(all, day)).sum(); }

    /** The length of each stay; a patient who came and left on one day was here for one day. */
    private static List<Long> days(List<Admission> left) { return left.stream().filter(a -> a.getDischargeDate() != null).map(a -> Math.max(1, ChronoUnit.DAYS.between(a.getAdmissionDate().toLocalDate(), a.getDischargeDate().toLocalDate()))).toList(); }

    private static long back(List<Admission> all, List<Admission> left) {
        return count(left, a -> all.stream().anyMatch(b -> b.getPatient().getId().equals(a.getPatient().getId()) && b.getAdmissionDate().isAfter(a.getDischargeDate()) && b.getAdmissionDate().isBefore(a.getDischargeDate().plusDays(30))));
    }

    // ── Emergency ─────────────────────────────────────────────────────────────

    Report emergency(Span s) {
        HospitalSettings limits = rules.get();
        List<EmergencyVisit> now = emergencies(s), then = emergencies(s.before());
        Report out = new Report()
                .figure("Visits", now.size(), Type.NUMBER, then.size(), null, null)
                .figure("Seen in time", inTime(now, limits), Type.PERCENT, inTime(then, limits), "UP", "Within the limit of their level")
                .figure("Wait for a doctor", median(waits(now)), Type.MINUTES, median(waits(then)), "DOWN", "Half of the patients wait less")
                .figure("Time in the department", median(minutes(now, EmergencyVisit::getArrivedAt, EmergencyVisit::getClosedAt)), Type.MINUTES, median(minutes(then, EmergencyVisit::getArrivedAt, EmergencyVisit::getClosedAt)), "DOWN", "Half of the patients stay less")
                .figure("Admitted", percent(count(now, ended("ADMITTED")), now.size()), Type.PERCENT, percent(count(then, ended("ADMITTED")), then.size()), null, null)
                .figure("Left without a doctor", percent(count(now, ended("LEFT")), now.size()), Type.PERCENT, percent(count(then, ended("LEFT")), then.size()), "DOWN", null);
        out.wide("Visits", null, Form.COLUMNS, columns(of("Date", s.step()), number("Visits")), s.along(now.stream().map(v -> v.getArrivedAt().toLocalDate()).toList()));
        out.wide("Levels", "Seen at once means within 5 minutes. The other limits stand in the settings.", Form.TABLE, columns(text("Level"), text("Time limit"), number("Visits"), of("Wait for a doctor", Type.MINUTES), of("Seen in time", Type.PERCENT), of("Admitted", Type.PERCENT)),
                IntStream.rangeClosed(1, 5).mapToObj(level -> {
                    List<EmergencyVisit> list = now.stream().filter(v -> v.getLevel() != null && v.getLevel() == level).toList();
                    return row(level + " " + List.of("At once", "Very urgent", "Urgent", "Less urgent", "Not urgent").get(level - 1), limit(limits.minutesFor(level)), (long) list.size(), median(waits(list)), inTime(list, limits), percent(count(list, ended("ADMITTED")), list.size()));
                }).toList());
        out.block("How they came", null, Form.BARS, columns(text("Kind"), number("Visits")), top(now, v -> HOW.get(v.getArrivalMode()), TOP));
        out.block("How it ended", null, Form.BARS, columns(text("Outcome"), number("Visits")), top(now, v -> v.getOutcome() == null ? "Still here" : ENDS.get(v.getOutcome()), TOP));
        out.block("Time of arrival", "The hour in which the patients came.", Form.COLUMNS, columns(text("Hour"), number("Visits")), hours(now.stream().map(v -> v.getArrivedAt().getHour()).toList()));
        out.block("Most frequent problems", "The diagnosis, or what the patient came with.", Form.BARS, columns(text("Problem"), number("Visits")), top(now, v -> v.getDiagnosis() != null ? v.getDiagnosis() : v.getComplaint(), TOP));
        List<List<Object>> steps = Pathways.ALL.stream().flatMap(p -> {
            List<EmergencyVisit> list = now.stream().filter(v -> p.key().equals(v.getPathway())).toList();
            return list.isEmpty() ? java.util.stream.Stream.empty() : p.steps().stream().map(step -> {
                List<Long> took = list.stream().filter(v -> v.getPathwayTimes() != null && v.getPathwayTimes().containsKey(step.key())).map(v -> Math.max(0, Duration.between(v.getArrivedAt(), LocalDateTime.parse(v.getPathwayTimes().get(step.key()))).toMinutes())).toList();
                return row(p.name(), step.name(), (long) took.size() + " of " + list.size(), (long) step.minutes(), median(took), percent(count(took, m -> m <= step.minutes()), took.size()));
            });
        }).toList();
        if (!steps.isEmpty()) out.wide("Where minutes count", "Minutes after the arrival. The middle one of all patients.", Form.TABLE, columns(text("Illness"), text("Step"), text("Done for"), of("Goal", Type.MINUTES), of("Took", Type.MINUTES), of("In time", Type.PERCENT)), steps);
        List<EmergencyVisit> legal = now.stream().filter(v -> Boolean.TRUE.equals(v.getMedicoLegal())).toList();
        if (!legal.isEmpty()) out.block("Medico-legal cases", legal.size() + " cases, the police was told about " + count(legal, v -> v.getPoliceToldAt() != null) + ".", Form.BARS, columns(text("What happened"), number("Cases")), top(legal, v -> v.getLegalKind() == null ? "Not recorded" : words(v.getLegalKind()), TOP));
        return out;
    }

    private static Predicate<EmergencyVisit> ended(String outcome) { return v -> outcome.equals(v.getOutcome()); }

    private static List<Long> waits(List<EmergencyVisit> list) { return minutes(list, EmergencyVisit::getArrivedAt, EmergencyVisit::getSeenAt); }

    private static Double inTime(List<EmergencyVisit> list, HospitalSettings limits) {
        List<EmergencyVisit> seen = list.stream().filter(v -> v.getSeenAt() != null && v.getLevel() != null).toList();
        return percent(count(seen, v -> minutes(v.getArrivedAt(), v.getSeenAt()).orElse(0L) <= Math.max(5, limits.minutesFor(v.getLevel()))), seen.size());
    }

    // ── Theatre ───────────────────────────────────────────────────────────────

    Report theatre(Span s, Long department) {
        List<OtProcedure> now = operations(s, department), then = operations(s.before(), department);
        List<OtSchedule> plans = plans(s, department), plansBefore = plans(s.before(), department);
        List<TheatreRooms.Use> uses = uses(s, now), usesBefore = uses(s.before(), then);
        Report out = new Report()
                .figure("Operations", now.size(), Type.NUMBER, then.size(), "UP", null)
                .figure("Emergencies", percent(count(plans, p -> "EMERGENCY".equals(p.getPriority())), plans.size()), Type.PERCENT, percent(count(plansBefore, p -> "EMERGENCY".equals(p.getPriority())), plansBefore.size()), null, "Of all plans")
                .figure("Cancelled", percent(count(plans, p -> "CANCELLED".equals(p.getStatus())), plans.size()), Type.PERCENT, percent(count(plansBefore, p -> "CANCELLED".equals(p.getStatus())), plansBefore.size()), "DOWN", "Of all plans")
                .figure("Started on time", onTime(plans, now), Type.PERCENT, onTime(plansBefore, then), "UP", "Up to " + ON_TIME + " minutes after the plan")
                .figure("Length of an operation", median(minutes(now, OtProcedure::getStartTime, OtProcedure::getEndTime)), Type.MINUTES, median(minutes(then, OtProcedure::getStartTime, OtProcedure::getEndTime)), null, "Half of them are shorter, from start to end")
                .figure("Blood lost", median(now.stream().map(OtProcedure::getBloodLossMl).filter(Objects::nonNull).map(Integer::longValue).toList()), Type.NUMBER, median(then.stream().map(OtProcedure::getBloodLossMl).filter(Objects::nonNull).map(Integer::longValue).toList()), "DOWN", "mL, half of the operations lose less");
        out.wide("Operations", null, Form.COLUMNS, columns(of("Date", s.step()), number("Operations")), s.along(now.stream().map(o -> o.getStartTime().toLocalDate()).toList()));
        out.block("Rooms", "Hours of the operations, without cleaning.", Form.TABLE, columns(text("Room"), number("Operations"), of("Hours", Type.DECIMAL), of("Longest", Type.MINUTES)), rank(groups(uses, u -> TheatreRooms.ROOMS.stream().filter(r -> r.id().equals(u.room())).map(TheatreRooms.Room::name).findFirst().orElse(u.room())), list -> {
            List<Long> took = minutes(list, TheatreRooms.Use::start, TheatreRooms.Use::end);
            return row((long) list.size(), took.stream().mapToLong(Long::longValue).sum() / 60.0, took.stream().max(Comparator.naturalOrder()).orElse(null));
        }));
        out.block("Departments", null, Form.BARS, columns(text("Department"), number("Operations")), top(now, o -> name(department(o.getAdmission())), TOP));
        out.block("Surgeons", null, Form.BARS, columns(text("Surgeon"), number("Operations")), top(now, o -> o.getSurgeon() != null ? o.getSurgeon() : o.getPrimarySurgeon(), TOP));
        out.block("Anesthesia", null, Form.BARS, columns(text("Kind"), number("Operations")), top(now.stream().map(o -> anaesthesia(o.getAdmission())).filter(Objects::nonNull).toList(), a -> ANAESTHESIA.getOrDefault(a, words(a)), TOP));
        out.wide("Most frequent operations", null, Form.BARS, columns(text("Operation"), number("Times")), top(now, OtProcedure::getProcedureName, TOP));
        return out;
    }

    private String anaesthesia(Admission a) { return anaesthesiaRepo.findByAdmissionIdOrderByCreatedDateDesc(a.getId()).stream().map(OtAnesthesia::getAnesthesiaType).filter(Objects::nonNull).findFirst().orElse(null); }

    private List<TheatreRooms.Use> uses(Span s, List<OtProcedure> operations) {
        Set<Long> stays = operations.stream().map(o -> o.getAdmission().getId()).collect(Collectors.toSet());
        return theatre.uses(s.from(), s.to()).stream().filter(u -> "DONE".equals(u.state()) && s.has(u.start()) && stays.contains(u.admissionId())).toList();
    }

    private static Double onTime(List<OtSchedule> plans, List<OtProcedure> operations) {
        List<Long> late = plans.stream().filter(p -> p.getScheduledTime() != null && p.getScheduledDate() != null && !"CANCELLED".equals(p.getStatus())).flatMap(p -> {
            LocalDateTime planned;
            try { planned = p.getScheduledDate().atTime(LocalTime.parse(p.getScheduledTime())); } catch (DateTimeException e) { return java.util.stream.Stream.empty(); }
            return operations.stream().filter(o -> o.getAdmission().getId().equals(p.getAdmission().getId())).map(o -> Duration.between(planned, o.getStartTime()).toMinutes()).min(Comparator.comparing(Math::abs)).stream();
        }).toList();
        return percent(count(late, m -> m <= ON_TIME), late.size());
    }

    // ── Reading ───────────────────────────────────────────────────────────────

    private List<Appointment> visits(Span s, Long department) { return appointmentRepo.findByDateBetween(s.from(), s.to()).stream().filter(a -> department == null || is(department(a), department)).toList(); }

    private List<Admission> stays(Long department) { return admissionRepo.findAll().stream().filter(a -> a.getStatus() != Admission.Status.PENDING && (department == null || is(department(a), department))).toList(); }

    private List<EmergencyVisit> emergencies(Span s) { return emergencyRepo.findByArrivedAtBetweenOrderByArrivedAtDescIdDesc(s.start(), s.end()).stream().filter(v -> s.has(v.getArrivedAt())).toList(); }

    private List<OtProcedure> operations(Span s, Long department) { return operationRepo.findByStartTimeBetweenOrderByStartTimeAscIdAsc(s.start(), s.end()).stream().filter(o -> s.has(o.getStartTime()) && (department == null || is(department(o.getAdmission()), department))).toList(); }

    private List<OtSchedule> plans(Span s, Long department) { return planRepo.findByScheduledDateBetweenOrderById(s.from(), s.to()).stream().filter(p -> department == null || is(department(p.getAdmission()), department)).toList(); }

    static Department department(Appointment a) { return a.getDepartment() != null ? a.getDepartment() : a.getDoctor() == null ? null : a.getDoctor().getDepartment(); }

    static Department department(Admission a) { return a.getDepartment() != null ? a.getDepartment() : a.getDoctor() == null ? null : a.getDoctor().getDepartment(); }

    private static boolean is(Department d, Long id) { return d != null && d.getId().equals(id); }

    static String name(Department d) { return d == null ? "No department" : d.getName(); }

    private static long size(Map<String, ? extends List<?>> groups, String name) { return groups.containsKey(name) ? groups.get(name).size() : 0; }

    /** One row for each group, the name first. */
    private static <T> List<List<Object>> rank(Map<String, List<T>> groups, Function<List<T>, List<Object>> cells) { return rank(groups, cells, 1); }

    /** @param by the column that decides about the order, counted with the name */
    private static <T> List<List<Object>> rank(Map<String, List<T>> groups, Function<List<T>, List<Object>> cells, int by) {
        return groups.entrySet().stream().map(e -> {
            List<Object> row = new ArrayList<>(List.of(e.getKey()));
            row.addAll(cells.apply(e.getValue()));
            return row;
        }).sorted(Comparator.comparing((List<Object> r) -> (Long) r.get(by)).reversed()).toList();
    }

    /** From the first to the last hour in which somebody came. */
    private static List<List<Object>> hours(List<Integer> list) {
        if (list.isEmpty()) return List.of();
        return IntStream.rangeClosed(Collections.min(list), Collections.max(list)).mapToObj(h -> row(String.format("%02d:00", h), count(list, x -> x == h))).toList();
    }

    /** "At once", "30 min", "1 h 30 min" */
    private static String limit(int minutes) {
        if (minutes == 0) return "At once";
        return ((minutes >= 60 ? minutes / 60 + " h " : "") + (minutes % 60 > 0 ? minutes % 60 + " min" : "")).strip();
    }

    static String words(String code) {
        String text = code.toLowerCase(Locale.ROOT).replace('_', ' ');
        return Character.toUpperCase(text.charAt(0)) + text.substring(1);
    }

    static Map<String, String> names(String... pairs) {
        Map<String, String> out = new LinkedHashMap<>();
        for (int i = 0; i < pairs.length; i += 2) out.put(pairs[i], pairs[i + 1]);
        return out;
    }
}
