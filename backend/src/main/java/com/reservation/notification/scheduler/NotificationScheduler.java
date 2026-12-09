package com.reservation.notification.scheduler;

import com.reservation.notification.entity.NotificationType;
import com.reservation.notification.repository.NotificationRepository;
import com.reservation.notification.service.NotificationService;
import com.reservation.notification.service.WaitlistService;
import com.reservation.reservation.entity.Reservation;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

import java.time.Clock;
import java.time.LocalDateTime;
import java.time.format.DateTimeFormatter;

/**
 * 1분마다
 *  - 30분 안에 시작하는 확정 예약에 "곧 이용 시작" 🔔 알림 (예약당 1번)
 *  - 원하던 시간이 지난 빈자리 알림 신청 종료
 * notification.scheduler.enabled=false 로 끌 수 있다 (테스트에서 사용).
 */
@Component
@ConditionalOnProperty(name = "notification.scheduler.enabled", havingValue = "true", matchIfMissing = true)
public class NotificationScheduler {

    private static final DateTimeFormatter TIME_FORMAT = DateTimeFormatter.ofPattern("HH:mm");

    private final NotificationRepository notificationRepository;
    private final NotificationService notificationService;
    private final WaitlistService waitlistService;
    private final Clock clock;

    public NotificationScheduler(NotificationRepository notificationRepository,
                                 NotificationService notificationService,
                                 WaitlistService waitlistService,
                                 Clock clock) {
        this.notificationRepository = notificationRepository;
        this.notificationService = notificationService;
        this.waitlistService = waitlistService;
        this.clock = clock;
    }

    @Scheduled(fixedDelay = 60_000, initialDelay = 20_000)
    @Transactional
    public void run() {
        LocalDateTime now = LocalDateTime.now(clock);
        for (Reservation r : notificationRepository.findConfirmedStartingBetween(now, now.plusMinutes(30))) {
            if (notificationService.alreadySent(r.getId(), NotificationType.REMINDER)) {
                continue;
            }
            notificationService.create(r.getUserId(), NotificationType.REMINDER, "곧 이용 시간이에요",
                    r.getSpace().getName() + " 예약이 " + r.getStartAt().format(TIME_FORMAT) + "에 시작해요.",
                    r.getSpace().getId(), r.getId(), r.getStartAt(), r.getEndAt());
        }
        waitlistService.expirePast();
    }
}
