package com.codeatlas.repository;

import com.codeatlas.entity.ProjectEntity;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.util.List;
import java.util.Optional;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.core.RowMapper;
import org.springframework.stereotype.Repository;

@Repository
public class ProjectRepository {

    private static final RowMapper<ProjectEntity> ROW_MAPPER = ProjectRepository::mapRow;

    private final JdbcTemplate jdbcTemplate;

    public ProjectRepository(JdbcTemplate jdbcTemplate) {
        this.jdbcTemplate = jdbcTemplate;
    }

    public void insert(ProjectEntity project) {
        jdbcTemplate.update(
                "INSERT INTO projects (id, name, created_at, language_summary, status) VALUES (?, ?, ?, ?, ?)",
                project.id(),
                project.name(),
                project.createdAt(),
                project.languageSummary(),
                project.status()
        );
    }

    public void updateStatus(String projectId, String status) {
        jdbcTemplate.update("UPDATE projects SET status = ? WHERE id = ?", status, projectId);
    }

    public void updateLanguageSummaryAndStatus(String projectId, String languageSummary, String status) {
        jdbcTemplate.update(
                "UPDATE projects SET language_summary = ?, status = ? WHERE id = ?",
                languageSummary,
                status,
                projectId
        );
    }

    public Optional<ProjectEntity> findById(String projectId) {
        List<ProjectEntity> rows = jdbcTemplate.query(
                "SELECT id, name, created_at, language_summary, status FROM projects WHERE id = ?",
                ROW_MAPPER,
                projectId
        );
        return rows.stream().findFirst();
    }

    public List<ProjectEntity> findAll(int limit, int offset) {
        return jdbcTemplate.query(
                "SELECT id, name, created_at, language_summary, status FROM projects "
                        + "ORDER BY created_at DESC, id ASC LIMIT ? OFFSET ?",
                ROW_MAPPER,
                limit,
                offset
        );
    }

    public long countAll() {
        Long count = jdbcTemplate.queryForObject("SELECT COUNT(*) FROM projects", Long.class);
        return count == null ? 0L : count;
    }

    public boolean deleteById(String projectId) {
        int affected = jdbcTemplate.update("DELETE FROM projects WHERE id = ?", projectId);
        return affected > 0;
    }

    private static ProjectEntity mapRow(ResultSet rs, int rowNum) throws SQLException {
        return new ProjectEntity(
                rs.getString("id"),
                rs.getString("name"),
                rs.getString("created_at"),
                rs.getString("language_summary"),
                rs.getString("status")
        );
    }
}
