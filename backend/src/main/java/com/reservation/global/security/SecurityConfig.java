
package com.reservation.global.security;

import jakarta.servlet.http.HttpServletResponse;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.HttpMethod;
import org.springframework.security.config.Customizer;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.annotation.web.configurers.AbstractHttpConfigurer;
import org.springframework.security.config.http.SessionCreationPolicy;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.security.web.authentication.UsernamePasswordAuthenticationFilter;
import org.springframework.web.cors.CorsConfiguration;
import org.springframework.web.cors.CorsConfigurationSource;
import org.springframework.web.cors.UrlBasedCorsConfigurationSource;

import java.io.IOException;
import java.util.List;

@Configuration
public class SecurityConfig {

    private final JwtTokenProvider jwtTokenProvider;
    private final List<String> allowedOrigins;

    public SecurityConfig(
            JwtTokenProvider jwtTokenProvider,
            @Value("${cors.allowed-origins}") List<String> allowedOrigins) {

        this.jwtTokenProvider = jwtTokenProvider;
        this.allowedOrigins = allowedOrigins;
    }

    @Bean
    public SecurityFilterChain securityFilterChain(
            HttpSecurity http) throws Exception {

        http
                // 쿠키 세션을 쓰지 않으므로 CSRF 불필요
                .csrf(AbstractHttpConfigurer::disable)
                .httpBasic(AbstractHttpConfigurer::disable)
                .formLogin(AbstractHttpConfigurer::disable)
                .cors(Customizer.withDefaults())
                .sessionManagement(s ->
                        s.sessionCreationPolicy(
                                SessionCreationPolicy.STATELESS
                        )
                )

                .authorizeHttpRequests(auth -> auth

                        // 에러 응답이 401로 가려지지 않게
                        .requestMatchers("/error").permitAll()
                        .requestMatchers(
                                HttpMethod.OPTIONS, "/**"
                        ).permitAll()

                        // 회원 (박경빈)
                        .requestMatchers(
                                HttpMethod.POST,
                                "/api/auth/login",
                                "/api/users"
                        ).permitAll()

                        .requestMatchers(
                                HttpMethod.GET,
                                "/api/users/check-id"
                        ).permitAll()

                        // 공간 조회는 로그인 없이 허용
                        .requestMatchers(
                                HttpMethod.GET,
                                "/api/spaces",
                                "/api/spaces/**"
                        ).permitAll()

                        .requestMatchers(
                                HttpMethod.GET,
                                "/uploads/**"
                        ).permitAll()

                        .requestMatchers(
                                "/api/test"
                        ).permitAll()

                        // 관리자
                        .requestMatchers(
                                "/api/admin/**"
                        ).hasRole("ADMIN")

                        // 예약 API는 JWT 인증 적용 완료
                        // 별도 permitAll 설정 없이 인증 필수

                        // TODO: 결제 API JWT 전환 후 제거 (가연 담당)
                        .requestMatchers(
                                "/api/payments/**"
                        ).permitAll()

                        // 나머지 API는 로그인 필수
                        .anyRequest().authenticated()
                )

                .exceptionHandling(e -> e

                        .authenticationEntryPoint(
                                (req, res, ex) ->
                                        writeError(
                                                res,
                                                HttpServletResponse.SC_UNAUTHORIZED,
                                                "UNAUTHORIZED",
                                                "로그인이 필요합니다."
                                        )
                        )

                        .accessDeniedHandler(
                                (req, res, ex) ->
                                        writeError(
                                                res,
                                                HttpServletResponse.SC_FORBIDDEN,
                                                "FORBIDDEN",
                                                "접근 권한이 없습니다."
                                        )
                        )
                )

                .addFilterBefore(
                        new JwtAuthenticationFilter(jwtTokenProvider),
                        UsernamePasswordAuthenticationFilter.class
                );

        return http.build();
    }

    @Bean
    public PasswordEncoder passwordEncoder() {
        return new BCryptPasswordEncoder();
    }

    @Bean
    public CorsConfigurationSource corsConfigurationSource() {

        CorsConfiguration config = new CorsConfiguration();

        config.setAllowedOrigins(allowedOrigins);

        config.setAllowedMethods(
                List.of(
                        "GET",
                        "POST",
                        "PUT",
                        "PATCH",
                        "DELETE",
                        "OPTIONS"
                )
        );

        config.setAllowedHeaders(List.of("*"));
        config.setMaxAge(3600L);

        UrlBasedCorsConfigurationSource source =
                new UrlBasedCorsConfigurationSource();

        source.registerCorsConfiguration("/api/**", config);

        return source;
    }

    // GlobalExceptionHandler와 같은 형식의 JSON 오류 응답
    private static void writeError(
            HttpServletResponse res,
            int status,
            String error,
            String message) throws IOException {

        res.setStatus(status);
        res.setContentType("application/json;charset=UTF-8");

        res.getWriter().write(
                "{\"status\":" + status
                        + ",\"error\":\"" + error
                        + "\",\"message\":\"" + message
                        + "\",\"errors\":{}}"
        );
    }
}

