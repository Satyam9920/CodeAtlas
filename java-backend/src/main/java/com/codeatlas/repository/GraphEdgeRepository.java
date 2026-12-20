package com.codeatlas.repository;

import com.codeatlas.entity.EdgeEntity;
import java.sql.PreparedStatement;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Types;
import java.util.ArrayList;
import java.util.List;
import java.util.Set;
import org.springframework.jdbc.core.BatchPreparedStatementSetter;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.core.RowMapper;
import org.springframework.stereotype.Repository;

@Repository
public class GraphEdgeRepository {

    private static final RowMapper<EdgeEntity> ROW_MAPPER = GraphEdgeRepository::mapRow;

    private final JdbcTemplate jdbcTemplate;

    public GraphEdgeRepository(JdbcTemplate jdbcTemplate) {
        this.jdbcTemplate = jdbcTemplate;
    }

    public void insertBatch(List<EdgeEntity> edges) {
        if (edges.isEmpty()) {
            return;
        }
        String sql = "INSERT INTO edges "
                + "(run_id, source_id, target_id, kind, evidence_file, evidence_line, confidence, derived_from_json) "
                + "VALUES (?, ?, ?, ?, ?, ?, ?, ?)";
        jdbcTemplate.batchUpdate(sql, new BatchPreparedStatementSetter() {
            @Override
            public void setValues(PreparedStatement ps, int i) throws SQLException {
                EdgeEntity e = edges.get(i);
                ps.setString(1, e.runId());
                ps.setString(2, e.sourceId());
                ps.setString(3, e.targetId());
                ps.setString(4, e.kind());
                if (e.evidenceFile() == null) {
                    ps.setNull(5, Types.VARCHAR);
                } else {
                    ps.setString(5, e.evidenceFile());
                }
                if (e.evidenceLine() == null) {
                    ps.setNull(6, Types.INTEGER);
                } else {
                    ps.setInt(6, e.evidenceLine());
                }
                ps.setString(7, e.confidence());
                if (e.derivedFromJson() == null) {
                    ps.setNull(8, Types.VARCHAR);
                } else {
                    ps.setString(8, e.derivedFromJson());
                }
            }

            @Override
            public int getBatchSize() {
                return edges.size();
            }
        });
    }

    public List<EdgeEntity> findByRunId(String runId) {
        return jdbcTemplate.query(
                "SELECT id, run_id, source_id, target_id, kind, evidence_file, evidence_line, confidence, derived_from_json "
                        + "FROM edges WHERE run_id = ? ORDER BY id ASC",
                ROW_MAPPER,
                runId
        );
    }

    public List<EdgeEntity> findByRunIdAndNodeSubset(
            String runId,
            Set<String> nodeKeys,
            List<String> edgeKinds
    ) {
        if (nodeKeys.isEmpty()) {
            return List.of();
        }
        StringBuilder sql = new StringBuilder(
                "SELECT id, run_id, source_id, target_id, kind, evidence_file, evidence_line, confidence, derived_from_json "
                        + "FROM edges WHERE run_id = ?");
        List<Object> params = new ArrayList<>();
        params.add(runId);

        if (edgeKinds != null && !edgeKinds.isEmpty()) {
            sql.append(" AND kind IN (");
            for (int i = 0; i < edgeKinds.size(); i++) {
                if (i > 0) {
                    sql.append(", ");
                }
                sql.append("?");
                params.add(edgeKinds.get(i));
            }
            sql.append(")");
        }

        sql.append(" ORDER BY id ASC");
        List<EdgeEntity> allMatchingKind = jdbcTemplate.query(sql.toString(), ROW_MAPPER, params.toArray());
        return allMatchingKind.stream()
                .filter(e -> nodeKeys.contains(e.sourceId()) && nodeKeys.contains(e.targetId()))
                .toList();
    }

    public List<EdgeEntity> findOutgoingByNode(String runId, String sourceId) {
        return jdbcTemplate.query(
                "SELECT id, run_id, source_id, target_id, kind, evidence_file, evidence_line, confidence, derived_from_json "
                        + "FROM edges WHERE run_id = ? AND source_id = ? ORDER BY id ASC",
                ROW_MAPPER,
                runId,
                sourceId
        );
    }

    public List<EdgeEntity> findIncomingByNode(String runId, String targetId) {
        return jdbcTemplate.query(
                "SELECT id, run_id, source_id, target_id, kind, evidence_file, evidence_line, confidence, derived_from_json "
                        + "FROM edges WHERE run_id = ? AND target_id = ? ORDER BY id ASC",
                ROW_MAPPER,
                runId,
                targetId
        );
    }

    public long countByRunId(String runId) {
        Long count = jdbcTemplate.queryForObject("SELECT COUNT(*) FROM edges WHERE run_id = ?", Long.class, runId);
        return count == null ? 0L : count;
    }

    private static EdgeEntity mapRow(ResultSet rs, int rowNum) throws SQLException {
        int lineVal = rs.getInt("evidence_line");
        Integer evidenceLine = rs.wasNull() ? null : lineVal;
        return new EdgeEntity(
                rs.getLong("id"),
                rs.getString("run_id"),
                rs.getString("source_id"),
                rs.getString("target_id"),
                rs.getString("kind"),
                rs.getString("evidence_file"),
                evidenceLine,
                rs.getString("confidence"),
                rs.getString("derived_from_json")
        );
    }
}
