package com.reservation.notification.controller;

import com.reservation.global.security.LoginUser;
import com.reservation.notification.dto.NotificationResponse;
import com.reservation.notification.dto.WaitlistDtos.WaitlistCreateRequest;
import com.reservation.notification.dto.WaitlistDtos.WaitlistResponse;
import com.reservation.notification.service.NotificationService;
import com.reservation.notification.service.WaitlistService;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

import java.util.List;
import java.util.Map;

/** 🔔 알림 + 빈자리 알림 API (담당: 양가연). 모두 로그인 필요 */
@RestController
@RequestMapping("/api")
public class NotificationController {

    private final NotificationService notificationService;
    private final WaitlistService waitlistService;

    public NotificationController(NotificationService notificationService, WaitlistService waitlistService) {
        this.notificationService = notificationService;
        this.waitlistService = waitlistService;
    }

    /** 내 알림 최근 30개 */
    @GetMapping("/notifications/me")
    public List<NotificationResponse> myNotifications(@AuthenticationPrincipal LoginUser loginUser) {
        return notificationService.getMine(getLoginUserId(loginUser));
    }

    /** 안 읽은 알림 수 (종 배지) */
    @GetMapping("/notifications/me/unread-count")
    public Map<String, Long> unreadCount(@AuthenticationPrincipal LoginUser loginUser) {
        return Map.of("count", notificationService.countUnread(getLoginUserId(loginUser)));
    }

    @PatchMapping("/notifications/{id}/read")
    public ResponseEntity<Void> read(@AuthenticationPrincipal LoginUser loginUser, @PathVariable Long id) {
        notificationService.markRead(id, getLoginUserId(loginUser));
        return ResponseEntity.noContent().build();
    }

    @PatchMapping("/notifications/me/read-all")
    public ResponseEntity<Void> readAll(@AuthenticationPrincipal LoginUser loginUser) {
        notificationService.markAllRead(getLoginUserId(loginUser));
        return ResponseEntity.noContent().build();
    }

    /** 빈자리 알림 신청 */
    @PostMapping("/waitlist")
    public ResponseEntity<WaitlistResponse> subscribe(@AuthenticationPrincipal LoginUser loginUser,
                                                      @RequestBody WaitlistCreateRequest request) {
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(waitlistService.subscribe(getLoginUserId(loginUser), request));
    }

    @GetMapping("/waitlist/me")
    public List<WaitlistResponse> myWaitlist(@AuthenticationPrincipal LoginUser loginUser) {
        return waitlistService.getMine(getLoginUserId(loginUser));
    }

    @DeleteMapping("/waitlist/{id}")
    public ResponseEntity<Void> cancel(@AuthenticationPrincipal LoginUser loginUser, @PathVariable Long id) {
        waitlistService.cancel(id, getLoginUserId(loginUser));
        return ResponseEntity.noContent().build();
    }

    private Long getLoginUserId(LoginUser loginUser) {
        if (loginUser == null) {
            throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "로그인이 필요합니다.");
        }
        return loginUser.id();
    }
}
