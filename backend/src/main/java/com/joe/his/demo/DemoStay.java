package com.joe.his.demo;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.node.MissingNode;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.LocalTime;

/** One hospital stay from the demo files, with the ids of the records created for it so far. */
final class DemoStay {

    final JsonNode c;
    final String name;
    final boolean past;
    final LocalDateTime in;
    /** When the patient leaves the hospital; null for somebody who is still here. */
    final LocalDateTime out;
    /** The last moment anything is written in the ward chart. */
    final LocalDateTime chartEnd;
    Long patientId, admissionId, doctorId, icuStayId, insuranceId;

    DemoStay(DemoRun run, JsonNode c, boolean past) {
        this.c = c;
        this.past = past;
        this.name = DemoPatients.key(c.get("p"));
        LocalDate day = run.now.toLocalDate().minusDays(c.get("day").asInt());
        this.in = c.has("hoursAgo") ? run.now.minusHours(c.get("hoursAgo").asInt()) : day.atTime(LocalTime.parse(c.get("time").asText()));
        JsonNode died = diedInIcu();
        if (!past) {
            this.out = null;
            this.chartEnd = run.now;
        } else if (!died.isMissingNode()) {
            this.out = on(died.asText()).plusHours(4);
            this.chartEnd = on(dis("deathAt").asText());
        } else {
            LocalTime leaves = c.has("leaveAt") ? LocalTime.parse(c.get("leaveAt").asText()) : LocalTime.of(14, 5).plusMinutes(Math.floorMod(name.hashCode(), 110));
            this.out = in.toLocalDate().plusDays(c.get("stay").asInt()).atTime(leaves);
            this.chartEnd = "ABSCONDED".equals(dischargeType()) ? out.minusMinutes(40) : out.minusMinutes(20);
        }
    }

    private JsonNode diedInIcu() {
        for (JsonNode stay : c.path("icu"))
            if ("DIED".equals(stay.path("until").path("outcome").asText())) return stay.get("until").get("at");
        return MissingNode.getInstance();
    }

    JsonNode dis(String field) { return c.path("dis").path(field); }

    String dischargeType() { return dis("type").asText("REGULAR"); }

    boolean insured() { return c.has("ins"); }

    String doctorLogin() { return DemoRun.login(c.get("doctor").asText()); }

    /** "1 06:30" is half past six on the day after the admission. */
    LocalDateTime on(String dayAndTime) {
        String[] p = dayAndTime.trim().split(" ");
        return in.toLocalDate().plusDays(Integer.parseInt(p[0])).atTime(LocalTime.parse(p[1]));
    }

    /** The given time of a later day, or so many minutes after the admission on the first day. */
    LocalDateTime on(int day, int hour, int minute, int minutesAfterAdmission) {
        return day == 0 ? in.plusMinutes(minutesAfterAdmission) : in.toLocalDate().plusDays(day).atTime(hour, minute);
    }

    /** 0 at admission, 1 at the end of the stay or now. */
    double progress(LocalDateTime t) {
        double all = java.time.Duration.between(in, chartEnd).toMinutes();
        return all <= 0 ? 1 : Math.max(0, Math.min(1, java.time.Duration.between(in, t).toMinutes() / all));
    }
}
