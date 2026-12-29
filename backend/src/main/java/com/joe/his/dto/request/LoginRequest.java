package com.joe.his.dto.request;

import jakarta.validation.constraints.NotBlank;
import lombok.Data;

@Data
public class LoginRequest {
    @NotBlank private String username;
    @NotBlank private String password;
    /** Only read when the server has asked for it, because the password is still the first one. */
    private String newPassword;
}
