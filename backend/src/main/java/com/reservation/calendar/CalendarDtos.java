package com.reservation.calendar;

import java.time.LocalDate;
import java.util.List;

public final class CalendarDtos {

    private CalendarDtos() {
    }

    /**
     * @param status FREE(여유) · BUSY(거의 참, 70% 이상) · FULL(1시간 이상 빈 시간 없음) · CLOSED(휴무) · PAST(지난 날)
     * @param rate   예약률(%) = 예약된 분 / 운영 분
     * @param availableSpaces 1시간 이상 예약 가능한 공간 수
     * @param mine   그날 내 예약(결제대기·확정)이 있는지
     */
    public record CalendarDay(LocalDate date, String status, int rate, int availableSpaces, boolean mine) {
    }

    public record CalendarMonthResponse(String month, Long spaceId, List<CalendarDay> days) {
    }
}
