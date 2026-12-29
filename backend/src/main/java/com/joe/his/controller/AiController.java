package com.joe.his.controller;

import com.fasterxml.jackson.databind.ObjectMapper;
import lombok.RequiredArgsConstructor;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;
import software.amazon.awssdk.auth.credentials.AwsBasicCredentials;
import software.amazon.awssdk.auth.credentials.StaticCredentialsProvider;
import software.amazon.awssdk.core.SdkBytes;
import software.amazon.awssdk.regions.Region;
import software.amazon.awssdk.services.bedrockruntime.BedrockRuntimeClient;
import software.amazon.awssdk.services.bedrockruntime.model.InvokeModelRequest;
import software.amazon.awssdk.services.bedrockruntime.model.InvokeModelResponse;

import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/ai")
@RequiredArgsConstructor
@PreAuthorize("@perm.has('TRIAGE_VIEW', 'OPD_VIEW', 'EMR_VIEW', 'LAB_VIEW', 'RADIOLOGY_VIEW', 'PHARMACY_VIEW', 'IPD_VIEW', 'OT_VIEW', 'MASTERS_VIEW')")
public class AiController {

    @Value("${aws.accessKeyId}")
    private String accessKeyId;

    @Value("${aws.secretAccessKey}")
    private String secretAccessKey;

    @Value("${aws.region}")
    private String region;

    @Value("${aws.bedrock.modelId}")
    private String modelId;

    private final ObjectMapper objectMapper;

    // Probe which model IDs are valid in the configured region
    @GetMapping("/probe")
    @PreAuthorize("@perm.isAdmin()")
    public ResponseEntity<?> probe() {
        List<String> candidates = List.of(
            "anthropic.claude-3-haiku-20240307-v1:0",
            "anthropic.claude-3-5-haiku-20241022-v1:0",
            "anthropic.claude-3-sonnet-20240229-v1:0",
            "anthropic.claude-3-5-sonnet-20241022-v2:0",
            "ap.anthropic.claude-3-haiku-20240307-v1:0",
            "ap.anthropic.claude-3-5-haiku-20241022-v1:0",
            "ap.anthropic.claude-3-5-sonnet-20241022-v2:0",
            "ap.anthropic.claude-3-sonnet-20240229-v1:0"
        );
        java.util.Map<String, String> results = new java.util.LinkedHashMap<>();
        String miniPrompt;
        try {
            miniPrompt = objectMapper.writeValueAsString(Map.of(
                "anthropic_version", "bedrock-2023-05-31",
                "max_tokens", 10,
                "messages", List.of(Map.of("role", "user", "content", "hi"))
            ));
        } catch (Exception e) { return ResponseEntity.status(500).body(Map.of("error", e.getMessage())); }

        BedrockRuntimeClient client = BedrockRuntimeClient.builder()
            .region(Region.of(region))
            .credentialsProvider(StaticCredentialsProvider.create(
                AwsBasicCredentials.create(accessKeyId, secretAccessKey)))
            .build();

        for (String id : candidates) {
            try {
                client.invokeModel(InvokeModelRequest.builder()
                    .modelId(id).contentType("application/json").accept("application/json")
                    .body(SdkBytes.fromUtf8String(miniPrompt)).build());
                results.put(id, "OK");
            } catch (Exception e) {
                String msg = e.getMessage();
                if (msg != null && msg.length() > 120) msg = msg.substring(0, 120);
                results.put(id, msg);
            }
        }
        client.close();
        return ResponseEntity.ok(results);
    }

    @PostMapping("/suggest")
    public ResponseEntity<?> suggest(@RequestBody Map<String, String> body) {
        String prompt = body.get("prompt");
        if (prompt == null || prompt.isBlank())
            return ResponseEntity.badRequest().body(Map.of("error", "prompt is required"));

        try {
            BedrockRuntimeClient client = BedrockRuntimeClient.builder()
                .region(Region.of(region))
                .credentialsProvider(StaticCredentialsProvider.create(
                    AwsBasicCredentials.create(accessKeyId, secretAccessKey)))
                .build();

            // Bedrock Anthropic Claude messages API payload
            Map<String, Object> payload = Map.of(
                "anthropic_version", "bedrock-2023-05-31",
                "max_tokens", 2048,
                "messages", List.of(Map.of("role", "user", "content", prompt))
            );

            String payloadJson = objectMapper.writeValueAsString(payload);

            InvokeModelRequest request = InvokeModelRequest.builder()
                .modelId(modelId)
                .contentType("application/json")
                .accept("application/json")
                .body(SdkBytes.fromUtf8String(payloadJson))
                .build();

            InvokeModelResponse response = client.invokeModel(request);
            String responseJson = response.body().asUtf8String();

            // Parse and extract text content from Bedrock response
            Map<?, ?> parsed = objectMapper.readValue(responseJson, Map.class);
            List<?> content = (List<?>) parsed.get("content");
            String text = "";
            if (content != null && !content.isEmpty()) {
                Map<?, ?> first = (Map<?, ?>) content.get(0);
                text = (String) first.get("text");
            }

            client.close();
            return ResponseEntity.ok(Map.of("text", text));

        } catch (Exception e) {
            return ResponseEntity.status(500).body(Map.of("error", e.getMessage()));
        }
    }
}
