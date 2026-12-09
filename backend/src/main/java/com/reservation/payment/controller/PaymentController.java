package com.reservation.payment.controller;

import com.reservation.payment.dto.PaymentDtos.CancelRequest;
import com.reservation.payment.dto.PaymentDtos.CancelResponse;
import com.reservation.payment.dto.PaymentDtos.PaymentConfirmRequest;
import com.reservation.payment.dto.PaymentDtos.PaymentCreateRequest;
import com.reservation.payment.dto.PaymentDtos.PaymentHistoryItem;
import com.reservation.payment.dto.PaymentDtos.PaymentReadyResponse;
import com.reservation.payment.dto.PaymentDtos.PaymentResponse;
import com.reservation.payment.dto.PaymentDtos.RefundQuoteResponse;
import com.reservation.global.security.LoginUser;
import com.reservation.payment.service.PaymentService;
import com.reservation.payment.service.RefundService;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

import java.util.List;

/**
 * 결제·환불 API (담당: 양가연)
 * 모든 API는 로그인 필수이며, 사용자는 JWT의 로그인 사용자(LoginUser)로 확인한다.
 * 요청 본문·쿼리에 userId를 받지 않는다. (예약 API와 같은 방식)
 *
 * POST /api/payments                                       결제 요청 (주문번호 발급)
 * POST /api/payments/confirm                               결제창 성공 후 승인
 * GET  /api/payments/me                                    내 결제·환불 내역
 * GET  /api/payments/reservations/{id}/refund-quote        예상 환불 금액
 * POST /api/payments/reservations/{id}/cancel              예약 취소 + 환불
 */
@RestController
@RequestMapping("/api/payments")
public class PaymentController {

    private final PaymentService paymentService;
    private final RefundService refundService;

    public PaymentController(PaymentService paymentService, RefundService refundService) {
        this.paymentService = paymentService;
        this.refundService = refundService;
    }

    @PostMapping
    public ResponseEntity<PaymentReadyResponse> request(
            @AuthenticationPrincipal LoginUser loginUser,
            @RequestBody PaymentCreateRequest request) {
        Long userId = getLoginUserId(loginUser);
        PaymentReadyResponse body = paymentService.requestPayment(request.reservationId(), userId);
        return ResponseEntity.status(HttpStatus.CREATED).body(body);
    }

    @PostMapping("/confirm")
    public PaymentResponse confirm(
            @AuthenticationPrincipal LoginUser loginUser,
            @RequestBody PaymentConfirmRequest request) {
        Long userId = getLoginUserId(loginUser);
        // 요청에 userId가 담겨 와도 무시하고 로그인 사용자로 덮어쓴다
        return paymentService.confirm(new PaymentConfirmRequest(
                request.paymentKey(), request.orderId(), request.amount(), userId));
    }

    @GetMapping("/me")
    public List<PaymentHistoryItem> history(@AuthenticationPrincipal LoginUser loginUser) {
        return paymentService.getHistory(getLoginUserId(loginUser));
    }

    @GetMapping("/reservations/{reservationId}/refund-quote")
    public RefundQuoteResponse refundQuote(
            @AuthenticationPrincipal LoginUser loginUser,
            @PathVariable Long reservationId) {
        return refundService.quote(reservationId, getLoginUserId(loginUser));
    }

    @PostMapping("/reservations/{reservationId}/cancel")
    public CancelResponse cancel(
            @AuthenticationPrincipal LoginUser loginUser,
            @PathVariable Long reservationId,
            @RequestBody(required = false) CancelRequest request) {
        String reason = request == null ? null : request.reason();
        return refundService.cancel(reservationId, getLoginUserId(loginUser), reason);
    }

    // 로그인 사용자 ID (예약 API의 getLoginUserId와 같은 방식)
    private Long getLoginUserId(LoginUser loginUser) {
        if (loginUser == null) {
            throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "로그인이 필요합니다.");
        }
        return loginUser.id();
    }
}
