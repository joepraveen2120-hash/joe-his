package com.joe.his.util;

import lombok.Getter;
import org.springframework.http.HttpStatus;

/** Thrown when a workflow rule is broken; returned to the client as {"message": "..."}. */
@Getter
public class ApiException extends RuntimeException {

    private final HttpStatus status;

    public ApiException(HttpStatus status, String message) {
        super(message);
        this.status = status;
    }

    public static ApiException badRequest(String message) { return new ApiException(HttpStatus.BAD_REQUEST, message); }
    public static ApiException notFound(String what)      { return new ApiException(HttpStatus.NOT_FOUND, what + " not found"); }
    public static ApiException forbidden(String message)  { return new ApiException(HttpStatus.FORBIDDEN, message); }
    /** The request is valid, but the record is not in a state that allows it. */
    public static ApiException conflict(String message)   { return new ApiException(HttpStatus.CONFLICT, message); }
}
