package com.joe.his.service;

import org.dcm4che3.data.*;
import org.dcm4che3.io.DicomInputStream;
import org.dcm4che3.io.DicomOutputStream;

import javax.imageio.ImageIO;
import javax.imageio.ImageReader;
import javax.imageio.stream.MemoryCacheImageInputStream;
import java.awt.image.*;
import java.io.*;
import java.nio.ByteBuffer;
import java.nio.ByteOrder;
import java.util.Iterator;

/**
 * Reads any DICOM file (including JPEG2000 lossless) and returns it
 * re-encoded as Little Endian Explicit uncompressed DICOM bytes.
 *
 * Uses the jj2000 library (bundled inside jai-imageio-jpeg2000) directly,
 * bypassing javax.imageio SPI which doesn't work in Spring Boot fat-JARs.
 */
public class DicomTranscoder {

    private DicomTranscoder() {}

    public static byte[] toUncompressed(File dcmFile) throws IOException {
        Attributes fmi;
        Attributes ds;

        // Read with IncludeBulkData.YES to get the raw compressed bytes as byte[]
        try (DicomInputStream dis = new DicomInputStream(dcmFile)) {
            dis.setIncludeBulkData(DicomInputStream.IncludeBulkData.YES);
            fmi = dis.readFileMetaInformation();
            ds  = dis.readDataset();
        }

        String ts = (fmi != null)
            ? fmi.getString(Tag.TransferSyntaxUID, UID.ExplicitVRLittleEndian)
            : UID.ExplicitVRLittleEndian;

        boolean isJpeg2000 = UID.JPEG2000Lossless.equals(ts)
                          || UID.JPEG2000.equals(ts)
                          || "1.2.840.10008.1.2.4.90".equals(ts)
                          || "1.2.840.10008.1.2.4.91".equals(ts);

        if (isJpeg2000) {
            // Extract the raw JPEG2000 codestream from the pixel data fragment
            Object pixObj = ds.getValue(Tag.PixelData);
            byte[] j2kBytes = extractJ2kBytes(pixObj);

            // Decode using ImageIO with J2KImageReader loaded via ContextClassLoader
            byte[] rawPixels = decodeJpeg2000(j2kBytes);

            // Replace pixel data with raw uncompressed bytes
            int rows = ds.getInt(Tag.Rows, 0);
            int cols = ds.getInt(Tag.Columns, 0);
            int bitsAllocated = ds.getInt(Tag.BitsAllocated, 16);
            int samplesPerPixel = ds.getInt(Tag.SamplesPerPixel, 1);

            ds.setBytes(Tag.PixelData, VR.OW, rawPixels);
        }

        Attributes newFmi = ds.createFileMetaInformation(UID.ExplicitVRLittleEndian);
        ByteArrayOutputStream baos = new ByteArrayOutputStream(512 * 1024);
        try (DicomOutputStream dos = new DicomOutputStream(baos, UID.ExplicitVRLittleEndian)) {
            dos.writeDataset(newFmi, ds);
        }
        return baos.toByteArray();
    }

    private static byte[] extractJ2kBytes(Object pixObj) {
        if (pixObj instanceof byte[]) return (byte[]) pixObj;
        if (pixObj instanceof Fragments) {
            Fragments frags = (Fragments) pixObj;
            // Fragment 0 is the offset table; fragment 1 is the actual data
            for (Object frag : frags) {
                if (frag instanceof byte[]) {
                    byte[] b = (byte[]) frag;
                    if (b.length > 0) return b;
                }
            }
        }
        throw new IllegalStateException("Cannot extract JPEG2000 bytes from: "
            + (pixObj == null ? "null" : pixObj.getClass().getName()));
    }

    private static byte[] decodeJpeg2000(byte[] j2kBytes) throws IOException {
        // Use ImageIO with the context classloader so the J2K reader SPI is found
        // inside Spring Boot's BOOT-INF/lib classloader
        ClassLoader orig = Thread.currentThread().getContextClassLoader();
        try {
            // Register J2K SPI explicitly into the IIORegistry via context CL
            registerJ2kSpi();

            Iterator<ImageReader> readers =
                ImageIO.getImageReadersByFormatName("jpeg2000");
            if (!readers.hasNext()) {
                readers = ImageIO.getImageReadersByMIMEType("image/jp2");
            }
            if (!readers.hasNext()) {
                throw new IOException("No JPEG2000 ImageIO reader available. "
                    + "Ensure jai-imageio-jpeg2000 is on the classpath.");
            }

            ImageReader reader = readers.next();
            try (MemoryCacheImageInputStream iis =
                    new MemoryCacheImageInputStream(new ByteArrayInputStream(j2kBytes))) {
                reader.setInput(iis);
                BufferedImage img = reader.read(0);
                return extractRawPixels(img);
            } finally {
                reader.dispose();
            }
        } finally {
            Thread.currentThread().setContextClassLoader(orig);
        }
    }

    private static volatile boolean j2kRegistered = false;

    @SuppressWarnings({"unchecked", "rawtypes"})
    private static synchronized void registerJ2kSpi() {
        if (j2kRegistered) return;
        j2kRegistered = true;
        try {
            ClassLoader cl = DicomTranscoder.class.getClassLoader();
            javax.imageio.spi.IIORegistry reg =
                javax.imageio.spi.IIORegistry.getDefaultInstance();

            Object rSpi = Class.forName(
                "com.github.jaiimageio.jpeg2000.impl.J2KImageReaderSpi", true, cl)
                .getDeclaredConstructor().newInstance();
            Object wSpi = Class.forName(
                "com.github.jaiimageio.jpeg2000.impl.J2KImageWriterSpi", true, cl)
                .getDeclaredConstructor().newInstance();

            // Use raw type to avoid generic type mismatch
            reg.registerServiceProvider(rSpi,
                (Class) javax.imageio.spi.ImageReaderSpi.class);
            reg.registerServiceProvider(wSpi,
                (Class) javax.imageio.spi.ImageWriterSpi.class);
        } catch (Throwable t) {
            System.err.println("[DicomTranscoder] Failed to register J2K SPI: " + t);
        }
    }

    private static byte[] extractRawPixels(BufferedImage img) {
        int w = img.getWidth();
        int h = img.getHeight();
        DataBuffer buf = img.getRaster().getDataBuffer();

        if (buf instanceof DataBufferShort) {
            short[] shorts = ((DataBufferShort) buf).getData();
            ByteBuffer bb = ByteBuffer.allocate(shorts.length * 2).order(ByteOrder.LITTLE_ENDIAN);
            for (short s : shorts) bb.putShort(s);
            return bb.array();
        }
        if (buf instanceof DataBufferUShort) {
            short[] shorts = ((DataBufferUShort) buf).getData();
            ByteBuffer bb = ByteBuffer.allocate(shorts.length * 2).order(ByteOrder.LITTLE_ENDIAN);
            for (short s : shorts) bb.putShort(s);
            return bb.array();
        }
        if (buf instanceof DataBufferByte) {
            return ((DataBufferByte) buf).getData();
        }
        if (buf instanceof DataBufferInt) {
            int[] ints = ((DataBufferInt) buf).getData();
            ByteBuffer bb = ByteBuffer.allocate(ints.length * 4).order(ByteOrder.LITTLE_ENDIAN);
            for (int v : ints) bb.putInt(v);
            return bb.array();
        }
        throw new IllegalStateException("Unsupported DataBuffer type: " + buf.getClass().getName());
    }
}
