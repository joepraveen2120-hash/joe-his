package com.joe.his.util;

import lombok.Getter;
import org.springframework.http.HttpStatus;

import java.util.LinkedHashMap;
import java.util.Map;

/** Thrown when a workflow rule is broken; returned to the client as {"message": "..."}. */
@Getter
public class ApiException extends RuntimeException {

    private final HttpStatus status;
    /** What stands beside the message in the answer. */
    private final Map<String, Object> more = new LinkedHashMap<>();

    public ApiException(HttpStatus status, String message) {
        super(message);
        this.status = status;
    }

    public static ApiException badRequest(String message) { return new ApiException(HttpStatus.BAD_REQUEST, message); }
    public static ApiException notFound(String what)      { return new ApiException(HttpStatus.NOT_FOUND, what + " not found"); }
    public static ApiException forbidden(String message)  { return new ApiException(HttpStatus.FORBIDDEN, message); }
    /** The request is valid, but the record is not in a state that allows it. */
    public static ApiException conflict(String message)   { return new ApiException(HttpStatus.CONFLICT, message); }

    /** Only the user can decide this. The form shows the message and sends the same again together with the answer. */
    public static ApiException question(String about, String message, Map<String, ?> more) {
        ApiException asked = conflict(message);
        asked.more.put("question", about);
        asked.more.putAll(more);
        return asked;
    }
}
