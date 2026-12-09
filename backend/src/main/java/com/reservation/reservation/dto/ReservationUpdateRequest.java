
package com.reservation.reservation.dto;

import java.time.LocalDateTime;

public record ReservationUpdateRequest(
        LocalDateTime startAt,
        LocalDateTime endAt
) {
}
