package com.reservation.notification.entity;

/** 🔔 알림 종류 */
public enum NotificationType {
    PAYMENT_CONFIRMED,  // 결제 완료·예약 확정
    REFUNDED,           // 예약 취소·환불
    EXPIRED,            // 결제 시간 초과로 예약 만료
    SLOT_OPENED,        // 빈자리 알림: 신청한 시간이 비었음
    REMINDER            // 이용 30분 전
}
