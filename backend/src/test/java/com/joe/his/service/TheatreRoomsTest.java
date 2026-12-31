package com.joe.his.service;

import com.joe.his.entity.BaseEntity;
import com.joe.his.entity.adt.Admission;
import com.joe.his.entity.common.HospitalSettings;
import com.joe.his.entity.ot.OtProcedure;
import com.joe.his.entity.ot.OtSchedule;
import com.joe.his.entity.ot.OtSurgeryRequest;
import com.joe.his.entity.patient.Patient;
import com.joe.his.repository.ot.OtProcedureRepository;
import com.joe.his.repository.ot.OtScheduleRepository;
import com.joe.his.repository.ot.OtSurgeryRequestRepository;
import com.joe.his.service.TheatreRooms.Use;
import com.joe.his.util.ApiException;
import com.joe.his.util.HisClock;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.Collection;
import java.util.List;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.Mockito.doAnswer;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

/** Several operations share a room on one day. Two of them must never have it at the same time, and moving one must not leave its old time taken. */
class TheatreRoomsTest {

    private static final LocalDate DAY = LocalDate.of(2027, 1, 4);
    /** The evening before: everything on DAY is still to come. */
    private static final LocalDateTime EVENING = DAY.minusDays(1).atTime(18, 0);

    private final OtScheduleRepository plans = mock(OtScheduleRepository.class);
    private final OtProcedureRepository operations = mock(OtProcedureRepository.class);
    private final OtSurgeryRequestRepository requests = mock(OtSurgeryRequestRepository.class);
    private final HospitalRules rules = mock(HospitalRules.class);
    private final TheatreRooms rooms = new TheatreRooms(plans, operations, requests, mock(Locks.class), rules);

    private final List<OtSchedule> planned = new ArrayList<>();
    private final List<OtProcedure> started = new ArrayList<>();
    private final List<OtSurgeryRequest> asked = new ArrayList<>();
    private long ids = 100;
    private LocalDateTime now = EVENING;

    @BeforeEach
    void memory() {
        when(rules.get()).thenReturn(new HospitalSettings());
        when(plans.findById(anyLong())).thenAnswer(call -> planned.stream().filter(p -> p.getId().equals(call.getArgument(0))).findFirst());
        when(plans.findByAdmissionIdInOrderById(any())).thenAnswer(call -> planned.stream().filter(p -> call.<Collection<Long>>getArgument(0).contains(p.getAdmission().getId())).toList());
        when(plans.findByScheduledDateBetweenOrderById(any(), any())).thenAnswer(call -> planned.stream()
                .filter(p -> p.getScheduledDate() != null && !p.getScheduledDate().isBefore(call.getArgument(0)) && !p.getScheduledDate().isAfter(call.getArgument(1))).toList());
        when(plans.save(any())).thenAnswer(call -> {
            OtSchedule p = call.getArgument(0);
            if (p.getId() == null) { p.setId(++ids); stamp(p); }
            planned.removeIf(x -> x.getId().equals(p.getId()));
            planned.add(p);
            return p;
        });
        doAnswer(call -> planned.remove(call.<OtSchedule>getArgument(0))).when(plans).delete(any());
        when(operations.findByAdmissionIdInAndStartTimeIsNotNullOrderById(any())).thenAnswer(call -> started.stream().filter(o -> call.<Collection<Long>>getArgument(0).contains(o.getAdmission().getId())).toList());
        when(requests.findByAdmissionIdInOrderById(any())).thenAnswer(call -> asked.stream().filter(r -> call.<Collection<Long>>getArgument(0).contains(r.getAdmission().getId())).toList());
    }

    // ── Several operations in one room ──

    @Test
    void aSecondOperationFitsIntoTheSameRoomOnceItIsClean() {
        save(plan(stay(1), "OT-2", "09:00", 90));
        save(plan(stay(2), "OT-2", "10:50", 60));
        save(plan(stay(3), "OT-2", "07:40", 60));   // over at 08:40, clean at 09:00
        assertEquals(List.of("07:40-08:40", "09:00-10:30", "10:50-11:50"), day("OT-2"));
    }

    @Test
    void theRoomIsNotFreeBeforeItIsClean() {
        save(plan(stay(1), "OT-2", "09:00", 90));
        assertEquals("OT-2 is taken from 09:00 to 10:50 for Asha 1. It is free for this operation from 10:50.", refused(plan(stay(2), "OT-2", "10:40", 30)));
        assertTrue(refused(plan(stay(2), "OT-2", "08:00", 45)).startsWith("OT-2 is taken from 09:00"), "over at 08:45, so not clean at 09:00");
        assertTrue(refused(plan(stay(2), "OT-2", "08:30", 300)).startsWith("OT-2 is taken from 09:00"), "longer than the one that is there");
        save(plan(stay(2), "OT-3", "10:40", 30));
        assertEquals(List.of("09:00-10:30"), day("OT-2"));
    }

    @Test
    void theNextFreeTimeIsOneInWhichTheWholeOperationFits() {
        save(plan(stay(1), "OT-1", "09:00", 60));   // to 10:20
        save(plan(stay(2), "OT-1", "11:00", 60));   // to 12:20: 40 minutes in between are not enough
        assertTrue(refused(plan(stay(3), "OT-1", "09:30", 60)).endsWith("from 12:20."));
        assertTrue(refused(plan(stay(3), "OT-1", "09:30", 20)).endsWith("from 10:20."));
        save(plan(stay(4), "OT-1", "22:30", 60));   // clean at 23:50
        assertTrue(refused(plan(stay(3), "OT-1", "22:00", 60)).endsWith("from 23:50."));
        save(plan(stay(5), "OT-5", "23:30", 40));   // clean at 00:30 on the next day
        assertTrue(refused(plan(stay(3), "OT-5", "23:45", 10)).endsWith("from 05 Jan, 00:30."));
    }

    @Test
    void anOperationThroughTheNightTakesTheRoomOnBothDays() {
        save(plan(stay(1), "OT-9", "23:00", 180));
        OtSchedule early = plan(stay(2), "OT-9", "02:00", 30);
        early.setScheduledDate(DAY.plusDays(1));
        assertTrue(refused(early).startsWith("OT-9 is taken from 04 Jan, 23:00 to 05 Jan, 02:20"));
        early.setScheduledTime("02:20");
        save(early);
        assertEquals(2, at(() -> rooms.uses(DAY.plusDays(1), DAY.plusDays(1))).size());
    }

    // ── What takes no room ──

    @Test
    void cancelledPlansAndPeopleWhoHaveLeftTakeNoRoom() {
        save(plan(stay(1), "OT-1", "09:00", 60)).setStatus("CANCELLED");
        save(plan(stay(2), "OT-1", "09:00", 60)).setStatus("POSTPONED");
        save(plan(stay(3), "OT-1", "09:00", 60)).getAdmission().setStatus(Admission.Status.DISCHARGED);
        assertEquals(List.of(), day("OT-1"));
        save(plan(stay(4), "OT-1", "09:00", 60));
        assertEquals(List.of("09:00-10:00"), day("OT-1"));
    }

    @Test
    void somebodyWhoHasLeftCannotBePlanned() {
        Admission gone = stay(1);
        gone.setStatus(Admission.Status.DISCHARGED);
        assertEquals("The patient is no longer in the hospital", refused(plan(gone, "OT-1", "09:00", 60)));
    }

    // ── The real times ──

    @Test
    void anOperationThatEndedEarlyGivesTheRoomBack() {
        OtSchedule first = save(plan(stay(1), "OT-1", "09:00", 180));
        now = DAY.atTime(10, 30);
        operation(first, "09:10", "10:00");
        assertEquals(List.of("09:10-10:00"), day("OT-1"));
        assertEquals("DONE", at(() -> rooms.uses(DAY, DAY)).get(0).state());
        save(plan(stay(2), "OT-1", "10:30", 60));
    }

    @Test
    void anOperationThatTakesLongerKeepsTheRoom() {
        OtSchedule first = save(plan(stay(1), "OT-1", "09:00", 60));
        now = DAY.atTime(11, 30);
        operation(first, "09:20", null);
        Use running = at(() -> rooms.uses(DAY, DAY)).get(0);
        assertEquals("RUNNING", running.state());
        assertEquals(DAY.atTime(11, 30), running.end());
        assertTrue(refused(plan(stay(2), "OT-1", "11:35", 60)).endsWith("from 11:50."));
    }

    @Test
    void anOperationThatNobodyEndedInTheRecordDoesNotBlockTheRoomForEver() {
        OtSchedule first = save(plan(stay(1), "OT-1", "09:00", 60));
        operation(first, "09:00", null);
        now = DAY.plusDays(3).atTime(12, 0);
        assertEquals(List.of("09:00-10:00"), day("OT-1"));
    }

    @Test
    void ofTwoOperationsOfOneStayEachBelongsToItsOwnPlan() {
        Admission stay = stay(1);
        OtSchedule first = save(plan(stay, "OT-1", "09:00", 60));
        ask(stay);
        OtSchedule second = plan(stay, "OT-1", "14:00", 60);
        save(second);
        operation(first, "09:05", "09:55");
        now = DAY.atTime(12, 0);
        assertEquals(List.of("09:05-09:55", "14:00-15:00"), day("OT-1"));
    }

    // ── Moving ──

    @Test
    void aNewPlanForTheSameOperationAsksAndTakesThePlaceOfTheFirst() {
        Admission stay = stay(1);
        OtSchedule first = save(plan(stay, "OT-1", "09:00", 60));
        ApiException asks = assertThrows(ApiException.class, () -> save(plan(stay, "OT-2", "09:30", 60)));
        assertEquals("moves", asks.getMore().get("question"));
        assertEquals(first.getId(), asks.getMore().get("plan"));
        assertEquals("This operation is planned already: 04 Jan, 09:00 in OT-1.", asks.getMessage());
        at(() -> rooms.save(plan(stay, "OT-2", "09:30", 60), first.getId(), false));
        assertEquals("CANCELLED", first.getStatus());
        assertTrue(first.getRemarks().endsWith("Replaced by the plan for 04 Jan, 09:30 in OT-2"));
        assertEquals(List.of(), day("OT-1"));
        assertEquals(List.of("09:30-10:30"), day("OT-2"));
    }

    @Test
    void aStayCanHaveASecondOperationButNotAtTheSameTime() {
        Admission stay = stay(1);
        save(plan(stay, "OT-1", "09:00", 60));
        ask(stay);
        assertEquals("The patient is planned at this time already: from 09:00 to 10:00 in OT-1. Change that plan or cancel it first.", refused(plan(stay, "OT-2", "09:30", 60)));
        save(plan(stay, "OT-2", "15:00", 60));
        assertEquals(2, planned.stream().filter(p -> "SCHEDULED".equals(p.getStatus())).count());
    }

    @Test
    void onlyAnOperationThatIsStillWantedCanBePlanned() {
        Admission stay = stay(1);
        asked.clear();
        assertEquals("Save the request for the operation first", refused(plan(stay, "OT-1", "09:00", 60)));
        OtSurgeryRequest first = ask(stay);
        first.setStatus("COMPLETED");
        assertTrue(refused(plan(stay, "OT-1", "09:00", 60)).startsWith("The operation is over."));
        first.setStatus("IN_PROGRESS");
        assertTrue(refused(plan(stay, "OT-1", "09:00", 60)).startsWith("The operation has started already."));
        first.setStatus("CANCELLED");
        assertTrue(refused(plan(stay, "OT-1", "09:00", 60)).startsWith("The operation was cancelled."));
        ask(stay);
        save(plan(stay, "OT-1", "09:00", 60));
    }

    @Test
    void whenTheSecondRequestIsCancelledThePlanIsForTheFirst() {
        Admission stay = stay(1);
        asked.get(0).setProposedProcedure("First");
        OtSurgeryRequest second = ask(stay);
        second.setStatus("CANCELLED");
        OtSchedule only = save(plan(stay, "OT-1", "09:00", 60));
        assertEquals("First", at(() -> rooms.uses(DAY, DAY)).get(0).operation());
        assertEquals(only.getId(), assertThrows(ApiException.class, () -> save(plan(stay, "OT-1", "14:00", 60))).getMore().get("plan"));
    }

    @Test
    void movingAPlanDoesNotMeetItself() {
        OtSchedule first = save(plan(stay(1), "OT-1", "09:00", 90)), other = save(plan(stay(2), "OT-1", "12:00", 60));
        save(copy(first, "09:30", 90));
        assertEquals(List.of("09:30-11:00", "12:00-13:00"), day("OT-1"));
        assertTrue(refused(copy(other, "11:10", 60)).startsWith("OT-1 is taken from 09:30 to 11:20 for Asha 1"));
    }

    @Test
    void whatIsNotMovedCanAlwaysBeSaved() {
        // Two plans from the time in which nobody looked at the hours
        OtSchedule first = old(plan(stay(1), "OT-1", "09:00", 90)), second = old(plan(stay(2), "OT-1", "10:00", 60));
        OtSchedule note = copy(second, "10:00", 60);
        note.setRemarks("Needs the large table");
        save(note);
        OtSchedule cancelled = copy(first, "09:00", null);
        cancelled.setStatus("CANCELLED");
        save(cancelled);
        assertEquals(List.of("10:00-11:00"), day("OT-1"));
    }

    @Test
    void aCancelledOperationGivesItsRoomBack() {
        Admission stay = stay(1);
        OtSchedule first = save(plan(stay, "OT-1", "09:00", 60));
        OtSurgeryRequest second = ask(stay);
        OtSchedule later = save(plan(stay, "OT-1", "15:00", 60));
        second.setStatus("CANCELLED");
        rooms.release(second);
        assertEquals("CANCELLED", later.getStatus());
        assertEquals("SCHEDULED", first.getStatus());
        assertEquals(List.of("09:00-10:00"), day("OT-1"));
    }

    @Test
    void thePlanOfAnOperationThatHasStartedStays() {
        Admission stay = stay(1);
        OtSchedule first = save(plan(stay, "OT-1", "09:00", 60));
        ask(stay);
        OtSchedule later = save(plan(stay, "OT-1", "15:00", 60));
        operation(first, "09:10", null);
        now = DAY.atTime(9, 30);
        OtSchedule cancelled = copy(first, "09:00", 60);
        cancelled.setStatus("CANCELLED");
        assertEquals("The operation has started already, so its plan stays in the record", refused(cancelled));
        assertThrows(ApiException.class, () -> rooms.delete(first.getId()));
        // A note on it is still possible, and the plan for the second operation can go
        OtSchedule note = copy(first, "09:00", 60);
        note.setRemarks("Large table used");
        save(note);
        rooms.delete(later.getId());
        assertEquals(List.of(first.getId()), planned.stream().map(OtSchedule::getId).toList());
        assertEquals("Plan not found", assertThrows(ApiException.class, () -> rooms.delete(later.getId())).getMessage());
    }

    // ── The team ──

    @Test
    void somebodyInTwoRoomsIsAskedAbout() {
        OtSchedule first = plan(stay(1), "OT-1", "09:00", 60), second = plan(stay(2), "OT-2", "09:45", 60);
        first.setAnesthesiologistName("Dr. Pooja Reddy");
        second.setAnesthesiologistName("dr.  pooja reddy");
        save(first);
        ApiException asks = assertThrows(ApiException.class, () -> save(second));
        assertEquals("team", asks.getMore().get("question"));
        assertEquals("dr.  pooja reddy is planned in OT-1 from 09:00 to 10:00.", asks.getMessage());
        at(() -> rooms.save(second, null, true));
        assertEquals(List.of("09:45-10:45"), day("OT-2"));

        // The cleaning of the room is no work for the surgeon
        OtSchedule third = plan(stay(3), "OT-3", "10:45", 30);
        third.setAnesthesiologistName("Dr. Pooja Reddy");
        save(third);
    }

    @Test
    void anotherSurgeonIsLookedAtLikeAnotherTime() {
        OtSchedule first = plan(stay(1), "OT-1", "09:00", 60), second = plan(stay(2), "OT-2", "09:00", 60);
        first.setSurgeonName("Dr. Anil Thomas");
        second.setSurgeonName("Dr. Shalini Verma");
        save(first);
        save(second);
        OtSchedule changed = copy(second, "09:00", 60);
        changed.setSurgeonName("Dr. Anil Thomas");
        assertEquals("Dr. Anil Thomas is planned in OT-1 from 09:00 to 10:00.", refused(changed));
    }

    // ── What a plan needs ──

    @Test
    void aPlanNeedsDayTimeLengthAndRoom() {
        assertTrue(refused(plan(stay(1), "OT-1", null, 60)).contains("time"));
        assertTrue(refused(plan(stay(1), "OT-1", "9 o'clock", 60)).contains("time"));
        assertTrue(refused(plan(stay(1), "OT-1", "09:00", null)).contains("how long"));
        assertTrue(refused(plan(stay(1), "OT-1", "09:00", 2000)).contains("1440"));
        assertTrue(refused(plan(stay(1), " ", "09:00", 60)).contains("room"));
        assertEquals("The theatre has no room OT-77", refused(plan(stay(1), "OT-77", "09:00", 60)));
        OtSchedule noDay = plan(stay(1), "OT-1", "09:00", 60);
        noDay.setScheduledDate(null);
        assertTrue(refused(noDay).contains("day"));
        assertTrue(planned.isEmpty());
    }

    @Test
    void anOldPlanWithoutALengthTakesTwoHours() {
        old(plan(stay(1), "OT-1", "09:00", null));
        assertEquals(List.of("09:00-11:00"), day("OT-1"));
    }

    // ── Helpers ──

    private interface Work<T> { T run(); }

    private <T> T at(Work<T> work) {
        List<T> out = new ArrayList<>();
        HisClock.at(now, () -> out.add(work.run()));
        return out.get(0);
    }

    private OtSchedule save(OtSchedule plan) { return at(() -> rooms.save(plan, null, false)); }

    private String refused(OtSchedule plan) { return assertThrows(ApiException.class, () -> save(plan)).getMessage(); }

    /** from-to of every operation in this room on DAY */
    private List<String> day(String room) {
        return at(() -> rooms.uses(DAY, DAY)).stream().filter(u -> room.equals(u.room())).map(u -> u.start().toLocalTime() + "-" + u.end().toLocalTime()).toList();
    }

    private Admission stay(long id) {
        Admission a = Admission.builder().id(id).status(Admission.Status.ADMITTED).patient(Patient.builder().id(id).firstName("Asha").lastName(String.valueOf(id)).mrn("MRN" + id).build()).build();
        if (asked.stream().noneMatch(r -> r.getAdmission().getId().equals(id))) ask(a);
        return a;
    }

    private OtSurgeryRequest ask(Admission stay) {
        OtSurgeryRequest r = OtSurgeryRequest.builder().id(++ids).admission(stay).proposedProcedure("Operation").status("PENDING").build();
        stamp(r);
        asked.add(r);
        return r;
    }

    private OtSchedule plan(Admission stay, String room, String time, Integer minutes) {
        return OtSchedule.builder().admission(stay).otRoom(room).scheduledDate(DAY).scheduledTime(time).estimatedDurationMinutes(minutes).status("SCHEDULED").build();
    }

    private OtSchedule copy(OtSchedule p, String time, Integer minutes) {
        OtSchedule c = plan(p.getAdmission(), p.getOtRoom(), time, minutes);
        c.setId(p.getId());
        c.setCreatedDate(p.getCreatedDate());
        return c;
    }

    /** Written without any check, as before. */
    private OtSchedule old(OtSchedule plan) { return plans.save(plan); }

    private void operation(OtSchedule plan, String from, String to) {
        OtProcedure o = OtProcedure.builder().id(++ids).admission(plan.getAdmission()).startTime(DAY.atTime(java.time.LocalTime.parse(from))).endTime(to == null ? null : DAY.atTime(java.time.LocalTime.parse(to))).build();
        stamp(o);
        started.add(o);
    }

    /** Every record is one second newer than the one before. */
    private void stamp(BaseEntity record) { record.setCreatedDate(EVENING.minusDays(1).plusSeconds(++ids)); }
}
