package com.kirzhq.home;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.YearMonth;
import java.time.ZoneId;

import org.springframework.jdbc.core.JdbcOperations;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RestController;

// Сводка для плитки «Финансы» на главной: только чтение таблицы transactions сервиса fin
@RestController
public class FinanceSummaryController {
    private static final ZoneId MOSCOW = ZoneId.of("Europe/Moscow");

    private final JdbcOperations jdbc;

    public FinanceSummaryController(JdbcOperations jdbc) {
        this.jdbc = jdbc;
    }

    @GetMapping("/api/finance/summary")
    Summary summary() {
        YearMonth month = YearMonth.now(MOSCOW);
        LocalDate from = month.atDay(1);
        LocalDate to = month.plusMonths(1).atDay(1);
        return jdbc.queryForObject("""
                select
                    coalesce(sum(amount) filter (where type = 'EXPENSE'), 0) as expenses,
                    coalesce(sum(amount) filter (where type = 'INCOME'), 0) as income,
                    count(*) as operations
                from transactions
                where transaction_date >= ? and transaction_date < ?
                  and excluded_from_totals = false
                """, (result, row) -> new Summary(
                        month.toString(),
                        result.getBigDecimal("expenses"),
                        result.getBigDecimal("income"),
                        result.getLong("operations")),
                from, to);
    }

    record Summary(String month, BigDecimal expenses, BigDecimal income, long operations) {}
}
