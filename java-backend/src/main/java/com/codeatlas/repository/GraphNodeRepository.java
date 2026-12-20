package com.codeatlas.repository;

import com.codeatlas.entity.NodeEntity;
import java.sql.PreparedStatement;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Types;
import java.util.ArrayList;
import java.util.List;
import java.util.Optional;
import org.springframework.jdbc.core.BatchPreparedStatementSetter;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.core.RowMapper;
import org.springframework.stereotype.Repository;

@Repository
public class GraphNodeRepository {

    private static final RowMapper<NodeEntity> ROW_MAPPER = GraphNodeRepository::mapRow;

    private final JdbcTemplate jdbcTemplate;

    public GraphNodeRepository(JdbcTemplate jdbcTemplate) {
        this.jdbcTemplate = jdbcTemplate;
    }

    public void insertBatch(List<NodeEntity> nodes) {
        if (nodes.isEmpty()) {
            return;
        }
        String sql = "INSERT INTO nodes "
                + "(run_id, stable_key, name, kind, language, file_path, start_line, end_line, metadata_json) "
                + "VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)";
        jdbcTemplate.batchUpdate(sql, new BatchPreparedStatementSetter() {
            @Override
            public void setValues(PreparedStatement ps, int i) throws SQLException {
                NodeEntity n = nodes.get(i);
                ps.setString(1, n.runId());
                ps.setString(2, n.stableKey());
                ps.setString(3, n.name());
                ps.setString(4, n.kind());
                ps.setString(5, n.language());
                setNullableString(ps, 6, n.filePath());
                setNullableInt(ps, 7, n.startLine());
                setNullableInt(ps, 8, n.endLine());
                setNullableString(ps, 9, n.metadataJson());
            }

            @Override
            public int getBatchSize() {
                return nodes.size();
            }
        });
    }

    public List<NodeEntity> findByRunId(String runId) {
        return jdbcTemplate.query(
                "SELECT id, run_id, stable_key, name, kind, language, file_path, start_line, end_line, metadata_json "
                        + "FROM nodes WHERE run_id = ? ORDER BY id ASC",
                ROW_MAPPER,
                runId
        );
    }

    public Optional<NodeEntity> findByRunIdAndStableKey(String runId, String stableKey) {
        List<NodeEntity> rows = jdbcTemplate.query(
                "SELECT id, run_id, stable_key, name, kind, language, file_path, start_line, end_line, metadata_json "
                        + "FROM nodes WHERE run_id = ? AND stable_key = ?",
                ROW_MAPPER,
                runId,
                stableKey
        );
        return rows.stream().findFirst();
    }

    public List<NodeEntity> findFiltered(
            String runId,
            String language,
            List<String> nodeKinds,
            String search,
            int limit,
            int offset
    ) {
        StringBuilder sql = new StringBuilder(
                "SELECT id, run_id, stable_key, name, kind, language, file_path, start_line, end_line, metadata_json "
                        + "FROM nodes WHERE run_id = ?");
        List<Object> params = new ArrayList<>();
        params.add(runId);

        appendFilterClauses(sql, params, language, nodeKinds, search);
        sql.append(" ORDER BY id ASC LIMIT ? OFFSET ?");
        params.add(limit);
        params.add(offset);

        return jdbcTemplate.query(sql.toString(), ROW_MAPPER, params.toArray());
    }

    public long countFiltered(String runId, String language, List<String> nodeKinds, String search) {
        StringBuilder sql = new StringBuilder("SELECT COUNT(*) FROM nodes WHERE run_id = ?");
        List<Object> params = new ArrayList<>();
        params.add(runId);
        appendFilterClauses(sql, params, language, nodeKinds, search);
        Long count = jdbcTemplate.queryForObject(sql.toString(), Long.class, params.toArray());
        return count == null ? 0L : count;
    }

    public long countByRunId(String runId) {
        Long count = jdbcTemplate.queryForObject("SELECT COUNT(*) FROM nodes WHERE run_id = ?", Long.class, runId);
        return count == null ? 0L : count;
    }

    private static void appendFilterClauses(
            StringBuilder sql,
            List<Object> params,
            String language,
            List<String> nodeKinds,
            String search
    ) {
        if (language != null && !language.isBlank() && !"all".equalsIgnoreCase(language)) {
            sql.append(" AND language = ?");
            params.add(language.toLowerCase());
        }
        if (nodeKinds != null && !nodeKinds.isEmpty()) {
            sql.append(" AND kind IN (");
            for (int i = 0; i < nodeKinds.size(); i++) {
                if (i > 0) {
                    sql.append(", ");
                }
                sql.append("?");
                params.add(nodeKinds.get(i));
            }
            sql.append(")");
        }
        if (search != null && !search.isBlank()) {
            String pattern = "%" + search.trim().toLowerCase() + "%";
            sql.append(" AND (LOWER(name) LIKE ? OR LOWER(COALESCE(file_path, '')) LIKE ? OR LOWER(stable_key) LIKE ?)");
            params.add(pattern);
            params.add(pattern);
            params.add(pattern);
        }
    }

    private static void setNullableString(PreparedStatement ps, int idx, String value) throws SQLException {
        if (value == null) {
            ps.setNull(idx, Types.VARCHAR);
        } else {
            ps.setString(idx, value);
        }
    }

    private static void setNullableInt(PreparedStatement ps, int idx, Integer value) throws SQLException {
        if (value == null) {
            ps.setNull(idx, Types.INTEGER);
        } else {
            ps.setInt(idx, value);
        }
    }

    private static NodeEntity mapRow(ResultSet rs, int rowNum) throws SQLException {
        int startVal = rs.getInt("start_line");
        Integer startLine = rs.wasNull() ? null : startVal;
        int endVal = rs.getInt("end_line");
        Integer endLine = rs.wasNull() ? null : endVal;
        return new NodeEntity(
                rs.getLong("id"),
                rs.getString("run_id"),
                rs.getString("stable_key"),
                rs.getString("name"),
                rs.getString("kind"),
                rs.getString("language"),
                rs.getString("file_path"),
                startLine,
                endLine,
                rs.getString("metadata_json")
        );
    }
}
