package com.codeatlas.repository;

import com.codeatlas.entity.AnalysisRunEntity;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.util.List;
import java.util.Optional;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.core.RowMapper;
import org.springframework.stereotype.Repository;

@Repository
public class AnalysisRunRepository {

    private static final RowMapper<AnalysisRunEntity> ROW_MAPPER = AnalysisRunRepository::mapRow;

    private final JdbcTemplate jdbcTemplate;

    public AnalysisRunRepository(JdbcTemplate jdbcTemplate) {
        this.jdbcTemplate = jdbcTemplate;
    }

    public void insert(AnalysisRunEntity run) {
        jdbcTemplate.update(
                "INSERT INTO analysis_runs (id, project_id, started_at, finished_at, status, schema_version, error_summary) "
                        + "VALUES (?, ?, ?, ?, ?, ?, ?)",
                run.id(),
                run.projectId(),
                run.startedAt(),
                run.finishedAt(),
                run.status(),
                run.schemaVersion(),
                run.errorSummary()
        );
    }

    public void updateCompletion(String runId, String finishedAt, String status, String errorSummary) {
        jdbcTemplate.update(
                "UPDATE analysis_runs SET finished_at = ?, status = ?, error_summary = ? WHERE id = ?",
                finishedAt,
                status,
                errorSummary,
                runId
        );
    }

    public Optional<AnalysisRunEntity> findById(String runId) {
        List<AnalysisRunEntity> rows = jdbcTemplate.query(
                "SELECT id, project_id, started_at, finished_at, status, schema_version, error_summary "
                        + "FROM analysis_runs WHERE id = ?",
                ROW_MAPPER,
                runId
        );
        return rows.stream().findFirst();
    }

    public Optional<AnalysisRunEntity> findByIdAndProjectId(String runId, String projectId) {
        List<AnalysisRunEntity> rows = jdbcTemplate.query(
                "SELECT id, project_id, started_at, finished_at, status, schema_version, error_summary "
                        + "FROM analysis_runs WHERE id = ? AND project_id = ?",
                ROW_MAPPER,
                runId,
                projectId
        );
        return rows.stream().findFirst();
    }

    public List<AnalysisRunEntity> findByProjectId(String projectId) {
        return jdbcTemplate.query(
                "SELECT id, project_id, started_at, finished_at, status, schema_version, error_summary "
                        + "FROM analysis_runs WHERE project_id = ? ORDER BY started_at DESC, id DESC",
                ROW_MAPPER,
                projectId
        );
    }

    public Optional<AnalysisRunEntity> findLatestByProjectId(String projectId) {
        List<AnalysisRunEntity> rows = jdbcTemplate.query(
                "SELECT id, project_id, started_at, finished_at, status, schema_version, error_summary "
                        + "FROM analysis_runs WHERE project_id = ? ORDER BY started_at DESC, id DESC LIMIT 1",
                ROW_MAPPER,
                projectId
        );
        return rows.stream().findFirst();
    }

    public Optional<AnalysisRunEntity> findLatestCompletedByProjectId(String projectId) {
        List<AnalysisRunEntity> rows = jdbcTemplate.query(
                "SELECT id, project_id, started_at, finished_at, status, schema_version, error_summary "
                        + "FROM analysis_runs WHERE project_id = ? AND status = 'COMPLETED' "
                        + "ORDER BY started_at DESC, id DESC LIMIT 1",
                ROW_MAPPER,
                projectId
        );
        return rows.stream().findFirst();
    }

    private static AnalysisRunEntity mapRow(ResultSet rs, int rowNum) throws SQLException {
        return new AnalysisRunEntity(
                rs.getString("id"),
                rs.getString("project_id"),
                rs.getString("started_at"),
                rs.getString("finished_at"),
                rs.getString("status"),
                rs.getString("schema_version"),
                rs.getString("error_summary")
        );
    }
}
