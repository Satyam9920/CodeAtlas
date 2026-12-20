package com.codeatlas.controller;

import com.codeatlas.dto.AnalysisRunResponse;
import com.codeatlas.dto.ProjectResponse;
import com.codeatlas.service.ProjectService;
import java.util.List;
import java.util.Map;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RequestPart;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MultipartFile;

@RestController
@RequestMapping("/api/projects")
public class ProjectController {

    private final ProjectService projectService;

    public ProjectController(ProjectService projectService) {
        this.projectService = projectService;
    }

    @PostMapping(consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    public ResponseEntity<ProjectResponse> createProject(
            @RequestPart("file") MultipartFile file,
            @RequestParam(value = "projectName", required = false) String projectName
    ) {
        ProjectResponse created = projectService.createProjectFromZip(file, projectName);
        return ResponseEntity.status(HttpStatus.CREATED).body(created);
    }

    @GetMapping
    public ResponseEntity<Map<String, Object>> listProjects(
            @RequestParam(value = "page", defaultValue = "0") int page,
            @RequestParam(value = "size", defaultValue = "20") int size
    ) {
        return ResponseEntity.ok(projectService.listProjects(page, size));
    }

    @GetMapping("/{id}")
    public ResponseEntity<ProjectResponse> getProject(@PathVariable("id") String id) {
        return ResponseEntity.ok(projectService.getProject(id));
    }

    @DeleteMapping("/{id}")
    public ResponseEntity<Void> deleteProject(@PathVariable("id") String id) {
        projectService.deleteProject(id);
        return ResponseEntity.noContent().build();
    }

    @GetMapping("/{id}/runs")
    public ResponseEntity<List<AnalysisRunResponse>> listRuns(@PathVariable("id") String id) {
        return ResponseEntity.ok(projectService.listRuns(id));
    }

    @GetMapping("/{id}/runs/{runId}")
    public ResponseEntity<AnalysisRunResponse> getRun(
            @PathVariable("id") String id,
            @PathVariable("runId") String runId
    ) {
        return ResponseEntity.ok(projectService.getRun(id, runId));
    }
}
