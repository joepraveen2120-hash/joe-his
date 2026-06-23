package com.joe.his.dto.response;

import lombok.AllArgsConstructor;
import lombok.Data;
import java.util.Set;

@Data
@AllArgsConstructor
public class LoginResponse {
    private Long id;
    private String token;
    private String username;
    private String role;
    private String fullName;
    private Set<String> permissions;
    private String firstName;
    private String lastName;
}
