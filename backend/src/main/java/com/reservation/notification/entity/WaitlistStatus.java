package com.reservation.notification.entity;

/** 빈자리 알림 신청 상태 */
public enum WaitlistStatus {
    WAITING,    // 자리 나기를 기다리는 중
    NOTIFIED,   // 자리가 나서 알림을 보냄
    CANCELED,   // 사용자가 신청 취소
    EXPIRED     // 원하던 시간이 지나 종료
}
