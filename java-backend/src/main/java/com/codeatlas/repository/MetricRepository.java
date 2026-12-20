package com.codeatlas.repository;

import com.codeatlas.entity.MetricEntity;
import java.sql.PreparedStatement;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Types;
import java.util.List;
import org.springframework.jdbc.core.BatchPreparedStatementSetter;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.core.RowMapper;
import org.springframework.stereotype.Repository;

@Repository
public class MetricRepository {

    private static final RowMapper<MetricEntity> ROW_MAPPER = MetricRepository::mapRow;

    private final JdbcTemplate jdbcTemplate;

    public MetricRepository(JdbcTemplate jdbcTemplate) {
        this.jdbcTemplate = jdbcTemplate;
    }

    public void insert(MetricEntity metric) {
        jdbcTemplate.update(
                "INSERT INTO metrics (run_id, metric_name, subject_id, value, details_json) VALUES (?, ?, ?, ?, ?)",
                ps -> {
                    ps.setString(1, metric.runId());
                    ps.setString(2, metric.metricName());
                    if (metric.subjectId() == null) {
                        ps.setNull(3, Types.VARCHAR);
                    } else {
                        ps.setString(3, metric.subjectId());
                    }
                    if (metric.value() == null) {
                        ps.setNull(4, Types.DOUBLE);
                    } else {
                        ps.setDouble(4, metric.value());
                    }
                    ps.setString(5, metric.detailsJson());
                }
        );
    }

    public void insertBatch(List<MetricEntity> metrics) {
        if (metrics.isEmpty()) {
            return;
        }
        String sql = "INSERT INTO metrics (run_id, metric_name, subject_id, value, details_json) VALUES (?, ?, ?, ?, ?)";
        jdbcTemplate.batchUpdate(sql, new BatchPreparedStatementSetter() {
            @Override
            public void setValues(PreparedStatement ps, int i) throws SQLException {
                MetricEntity metric = metrics.get(i);
                ps.setString(1, metric.runId());
                ps.setString(2, metric.metricName());
                if (metric.subjectId() == null) {
                    ps.setNull(3, Types.VARCHAR);
                } else {
                    ps.setString(3, metric.subjectId());
                }
                if (metric.value() == null) {
                    ps.setNull(4, Types.DOUBLE);
                } else {
                    ps.setDouble(4, metric.value());
                }
                ps.setString(5, metric.detailsJson());
            }

            @Override
            public int getBatchSize() {
                return metrics.size();
            }
        });
    }

    public List<MetricEntity> findByRunId(String runId) {
        return jdbcTemplate.query(
                "SELECT id, run_id, metric_name, subject_id, value, details_json FROM metrics WHERE run_id = ? ORDER BY id ASC",
                ROW_MAPPER,
                runId
        );
    }

    public List<MetricEntity> findByRunIdAndMetricName(String runId, String metricName) {
        return jdbcTemplate.query(
                "SELECT id, run_id, metric_name, subject_id, value, details_json "
                        + "FROM metrics WHERE run_id = ? AND metric_name = ? ORDER BY id ASC",
                ROW_MAPPER,
                runId,
                metricName
        );
    }

    public long countByRunIdAndMetricName(String runId, String metricName) {
        Long count = jdbcTemplate.queryForObject(
                "SELECT COUNT(*) FROM metrics WHERE run_id = ? AND metric_name = ?",
                Long.class,
                runId,
                metricName
        );
        return count == null ? 0L : count;
    }

    private static MetricEntity mapRow(ResultSet rs, int rowNum) throws SQLException {
        double rawVal = rs.getDouble("value");
        Double value = rs.wasNull() ? null : rawVal;
        return new MetricEntity(
                rs.getLong("id"),
                rs.getString("run_id"),
                rs.getString("metric_name"),
                rs.getString("subject_id"),
                value,
                rs.getString("details_json")
        );
    }
}
