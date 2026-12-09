package com.reservation.notification.event;

import com.reservation.notification.entity.NotificationType;
import com.reservation.notification.service.NotificationService;
import com.reservation.notification.service.WaitlistService;
import com.reservation.reservation.entity.Reservation;
import com.reservation.reservation.repository.ReservationRepository;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.event.TransactionPhase;
import org.springframework.transaction.event.TransactionalEventListener;

import java.time.format.DateTimeFormatter;

/**
 * 결제·취소·만료가 DB에 확정(커밋)된 뒤 🔔 알림을 만들고, 자리가 풀렸으면 빈자리 알림을 보낸다.
 * 알림이 실패해도 결제·취소 자체에는 영향이 없다. (담당: 양가연)
 */
@Component
public class ReservationEventListener {

    private static final Logger log = LoggerFactory.getLogger(ReservationEventListener.class);
    private static final DateTimeFormatter SLOT_FORMAT = DateTimeFormatter.ofPattern("M/d HH:mm");
    private static final DateTimeFormatter TIME_FORMAT = DateTimeFormatter.ofPattern("HH:mm");

    private final ReservationRepository reservationRepository;
    private final NotificationService notificationService;
    private final WaitlistService waitlistService;

    public ReservationEventListener(ReservationRepository reservationRepository,
                                    NotificationService notificationService,
                                    WaitlistService waitlistService) {
        this.reservationRepository = reservationRepository;
        this.notificationService = notificationService;
        this.waitlistService = waitlistService;
    }

    @TransactionalEventListener(phase = TransactionPhase.AFTER_COMMIT, fallbackExecution = true)
    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public void on(ReservationEvent event) {
        try {
            Reservation r = reservationRepository.findById(event.reservationId()).orElse(null);
            if (r == null) {
                return;
            }
            String spaceName = r.getSpace().getName();
            String slot = spaceName + " " + r.getStartAt().format(SLOT_FORMAT) + "~" + r.getEndAt().format(TIME_FORMAT);

            switch (event.type()) {
                case CONFIRMED -> notify(r, NotificationType.PAYMENT_CONFIRMED, "결제가 완료됐어요",
                        slot + " 예약이 확정됐어요. (" + won(event.amount()) + ")");
                case REFUNDED -> notify(r, NotificationType.REFUNDED, "예약이 취소됐어요",
                        slot + " 예약을 취소했어요. 환불 " + won(event.amount()) + " (" + event.refundRate() + "%)");
                case EXPIRED -> notify(r, NotificationType.EXPIRED, "결제 시간이 지나 예약이 취소됐어요",
                        slot + " 예약은 10분 안에 결제되지 않아 자동 취소됐어요.");
                case CANCELLED -> {
                    // 결제 전 취소는 사용자가 직접 한 것이라 화면 토스트로 충분
                }
            }

            if (event.type().freesSlot()) {
                int sent = waitlistService.notifyFreedSlot(r.getSpace().getId(), spaceName, r.getStartAt(), r.getEndAt());
                if (sent > 0) {
                    log.info("빈자리 알림 {}건 발송 spaceId={} reservationId={}", sent, r.getSpace().getId(), r.getId());
                }
            }
        } catch (RuntimeException e) {
            log.warn("알림 처리 실패 reservationId={} type={}", event.reservationId(), event.type(), e);
        }
    }

    private void notify(Reservation r, NotificationType type, String title, String message) {
        notificationService.create(r.getUserId(), type, title, message,
                r.getSpace().getId(), r.getId(), r.getStartAt(), r.getEndAt());
    }

    private static String won(int amount) {
        return String.format("%,d원", amount);
    }
}
