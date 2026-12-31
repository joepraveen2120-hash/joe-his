package com.joe.his.config;

import com.joe.his.controller.*;
import com.joe.his.util.ApiException;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;

import java.util.LinkedHashMap;
import java.util.Map;

@RestControllerAdvice(assignableTypes = {
        BillingController.class, InsuranceController.class, IcuController.class, DischargeController.class,
        MrdController.class, FollowUpController.class, EmrController.class, DemoDataController.class,
        AdmissionController.class, IpdController.class, DicomController.class, LabCatalogueController.class,
        DepartmentController.class, ServiceController.class, WardController.class, BedController.class,
        AppointmentController.class, DoctorScheduleController.class, OtController.class,
        PayerController.class, InsurancePlanController.class, RadiologyProcedureController.class, UserController.class,
        SettingsController.class, EmergencyController.class, BloodBankController.class, ReportController.class })
public class ApiExceptionHandler {

    @ExceptionHandler(ApiException.class)
    public ResponseEntity<?> handle(ApiException e) {
        Map<String, Object> body = new LinkedHashMap<>(e.getMore());
        body.put("message", e.getMessage());
        return ResponseEntity.status(e.getStatus()).body(body);
    }

    @ExceptionHandler(DataIntegrityViolationException.class)
    public ResponseEntity<?> handle(DataIntegrityViolationException e) {
        String cause = String.valueOf(e.getMostSpecificCause().getMessage());
        String msg = cause.contains("too long") ? "One of the values is too long. Please shorten it."
                   : "Could not save: the record conflicts with existing data.";
        return ResponseEntity.badRequest().body(Map.of("message", msg));
    }
}
