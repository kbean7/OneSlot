package com.reservation.notification.event;

/**
 * 결제·취소·만료로 예약 상태가 바뀌었을 때 결제 코드가 발행하는 이벤트 (담당: 양가연)
 * 트랜잭션이 커밋된 뒤 알림·빈자리 알림을 처리한다. (ReservationEventListener)
 *
 * @param amount     CONFIRMED: 결제 금액, REFUNDED: 환불 금액
 * @param refundRate REFUNDED: 환불률(%)
 */
public record ReservationEvent(Long reservationId, Type type, int amount, int refundRate) {

    public enum Type {
        /** 결제 완료로 예약 확정 */
        CONFIRMED,
        /** 결제한 예약 취소 + 환불 → 자리 풀림 */
        REFUNDED,
        /** 결제 전 예약 취소 → 자리 풀림 */
        CANCELLED,
        /** 결제 시간 초과로 만료 → 자리 풀림 */
        EXPIRED;

        public boolean freesSlot() {
            return this != CONFIRMED;
        }
    }

    public static ReservationEvent confirmed(Long reservationId, int amount) {
        return new ReservationEvent(reservationId, Type.CONFIRMED, amount, 0);
    }

    public static ReservationEvent refunded(Long reservationId, int refundAmount, int refundRate) {
        return new ReservationEvent(reservationId, Type.REFUNDED, refundAmount, refundRate);
    }

    public static ReservationEvent cancelled(Long reservationId) {
        return new ReservationEvent(reservationId, Type.CANCELLED, 0, 0);
    }

    public static ReservationEvent expired(Long reservationId) {
        return new ReservationEvent(reservationId, Type.EXPIRED, 0, 0);
    }
}
