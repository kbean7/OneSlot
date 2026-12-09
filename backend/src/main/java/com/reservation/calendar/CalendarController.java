package com.reservation.calendar;

import com.reservation.calendar.CalendarDtos.CalendarMonthResponse;
import com.reservation.global.security.LoginUser;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

/** 월간 예약 달력 (담당: 양가연) */
@RestController
@RequestMapping("/api/calendar")
public class CalendarController {

    private final CalendarService calendarService;

    public CalendarController(CalendarService calendarService) {
        this.calendarService = calendarService;
    }

    /**
     * GET /api/calendar/month?month=2026-12            → 전체 공간
     * GET /api/calendar/month?month=2026-12&spaceId=3  → 공간 하나
     */
    @GetMapping("/month")
    public CalendarMonthResponse month(@AuthenticationPrincipal LoginUser loginUser,
                                       @RequestParam(required = false) String month,
                                       @RequestParam(required = false) Long spaceId) {
        return calendarService.getMonth(month, spaceId, loginUser == null ? null : loginUser.id());
    }
}
