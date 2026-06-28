package com.joe.his.service;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

import java.io.*;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.*;

/**
 * Minimal DICOM tag extractor — explicit-VR little-endian (and implicit-VR fallback).
 * Reads only the requested tags, stopping early once all are found.
 */
public class DicomTagReader {

    private static final Logger log = LoggerFactory.getLogger(DicomTagReader.class);

    public static final int TAG_TRANSFER_SYNTAX    = 0x00020010;
    public static final int TAG_ACCESSION_NUMBER   = 0x00080050;
    public static final int TAG_MODALITY           = 0x00080060;
    public static final int TAG_PATIENT_NAME       = 0x00100010;
    public static final int TAG_PATIENT_ID         = 0x00100020;
    public static final int TAG_STUDY_INSTANCE_UID = 0x0020000D;

    public static Map<Integer, String> readTags(Path dcmFile, int... targetTags) {
        Map<Integer, String> result = new HashMap<>();
        Set<Integer> needed = new HashSet<>();
        for (int t : targetTags) needed.add(t);
        needed.add(TAG_TRANSFER_SYNTAX);

        try (InputStream raw = new BufferedInputStream(Files.newInputStream(dcmFile))) {
            byte[] preamble = new byte[128];
            readFully(raw, preamble);

            byte[] magic = new byte[4];
            readFully(raw, magic);
            if (magic[0] != 'D' || magic[1] != 'I' || magic[2] != 'C' || magic[3] != 'M') {
                log.debug("Not a DICOM file: {}", dcmFile);
                return result;
            }

            boolean explicitVR = true;
            boolean afterMeta  = false;

            while (!needed.isEmpty()) {
                int[] ge = readTagLE(raw);
                if (ge == null) break;
                int group = ge[0], elem = ge[1];
                int tag   = (group << 16) | elem;

                if (group != 0x0002 && !afterMeta) {
                    afterMeta = true;
                    String ts = result.get(TAG_TRANSFER_SYNTAX);
                    if (ts != null && ts.trim().equals("1.2.840.10008.1.2")) explicitVR = false;
                    needed.remove(TAG_TRANSFER_SYNTAX);
                }

                long length;
                if (explicitVR) {
                    byte[] vrBytes = new byte[2];
                    readFully(raw, vrBytes);
                    String vr = new String(vrBytes, "ASCII");
                    if (isLongVR(vr)) {
                        skip(raw, 2);
                        length = readU32LE(raw);
                    } else {
                        length = readU16LE(raw);
                    }
                } else {
                    length = readU32LE(raw);
                }

                if (length == 0xFFFFFFFFL) break;

                if (needed.contains(tag)) {
                    int readLen = (int) Math.min(length, 512);
                    byte[] value = new byte[readLen];
                    readFully(raw, value);
                    if (length > readLen) skip(raw, length - readLen);
                    result.put(tag, new String(value, "ISO-8859-1").trim().replace("\0", ""));
                    needed.remove(tag);
                } else {
                    if (length > 0) skip(raw, length);
                }
            }
        } catch (EOFException ignored) {
        } catch (Exception e) {
            log.debug("DICOM tag read error {}: {}", dcmFile, e.getMessage());
        }
        return result;
    }

    private static boolean isLongVR(String vr) {
        return switch (vr) {
            case "OB","OD","OF","OL","OW","SQ","UC","UN","UR","UT" -> true;
            default -> false;
        };
    }

    private static int[] readTagLE(InputStream in) throws IOException {
        int b0 = in.read(); if (b0 < 0) return null;
        int b1 = in.read(); if (b1 < 0) return null;
        int b2 = in.read(); if (b2 < 0) return null;
        int b3 = in.read(); if (b3 < 0) return null;
        return new int[]{ b0 | (b1 << 8), b2 | (b3 << 8) };
    }

    private static long readU16LE(InputStream in) throws IOException {
        int b0 = in.read(); if (b0 < 0) throw new EOFException();
        int b1 = in.read(); if (b1 < 0) throw new EOFException();
        return b0 | (b1 << 8);
    }

    private static long readU32LE(InputStream in) throws IOException {
        long b0 = in.read(); if (b0 < 0) throw new EOFException();
        long b1 = in.read(); if (b1 < 0) throw new EOFException();
        long b2 = in.read(); if (b2 < 0) throw new EOFException();
        long b3 = in.read(); if (b3 < 0) throw new EOFException();
        return b0 | (b1 << 8) | (b2 << 16) | (b3 << 24);
    }

    private static void readFully(InputStream in, byte[] buf) throws IOException {
        int offset = 0;
        while (offset < buf.length) {
            int n = in.read(buf, offset, buf.length - offset);
            if (n < 0) throw new EOFException();
            offset += n;
        }
    }

    private static void skip(InputStream in, long n) throws IOException {
        long rem = n;
        while (rem > 0) {
            long s = in.skip(rem);
            if (s <= 0) { if (in.read() < 0) return; rem--; } else rem -= s;
        }
    }
}
