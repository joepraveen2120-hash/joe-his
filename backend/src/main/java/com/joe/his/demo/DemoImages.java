package com.joe.his.demo;

import com.joe.his.entity.patient.Patient;
import com.joe.his.entity.radiology.RadiologyOrder;
import jakarta.persistence.EntityManager;
import lombok.RequiredArgsConstructor;
import org.dcm4che3.data.Attributes;
import org.dcm4che3.data.Tag;
import org.dcm4che3.data.UID;
import org.dcm4che3.data.VR;
import org.dcm4che3.io.DicomOutputStream;
import org.dcm4che3.util.UIDUtils;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

import java.awt.image.BufferedImage;
import java.io.IOException;
import java.io.UncheckedIOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.Paths;
import java.time.LocalDateTime;
import java.time.format.DateTimeFormatter;
import java.util.List;
import java.util.Map;

/**
 * Sample images for the finished scans, so that the DICOM viewer can be tried out. They are kept like a study that arrives
 * from a scanner: a folder with the number of the study in the image store, and that number on the order.
 */
@Component
@RequiredArgsConstructor
class DemoImages {

    private record Kind(String code, String storage) {}

    private record Study(Long orderId, String uid, Path folder, int images, LocalDateTime arrivedAt) {}

    private static final Logger log = LoggerFactory.getLogger(DemoImages.class);
    private static final int MINUTES_UNTIL_ARRIVAL = 12;
    private static final DateTimeFormatter DATE = DateTimeFormatter.ofPattern("yyyyMMdd"), TIME = DateTimeFormatter.ofPattern("HHmmss");
    private static final Map<String, Kind> KINDS = Map.of(
            "X-Ray", new Kind("CR", UID.ComputedRadiographyImageStorage), "CT Scan", new Kind("CT", UID.CTImageStorage),
            "MRI", new Kind("MR", UID.MRImageStorage), "Ultrasound", new Kind("US", UID.UltrasoundImageStorage));

    private final EntityManager em;

    @Value("${dicom.store.dir:}")
    private String storeFolder;

    /**
     * Gives every scan that has no images yet a set of its own and returns their number.
     * The demo data is complete without them, so an image store that cannot be used only leaves a warning in the log.
     */
    int add(LocalDateTime now) { return add(now, 0L); }

    /** The same, only for the scans that were ordered after the given one. */
    int add(LocalDateTime now, Long after) {
        List<RadiologyOrder> scans = em.createQuery("SELECT o FROM RadiologyOrder o JOIN FETCH o.patient WHERE o.studyInstanceUid IS NULL AND o.status NOT IN :notScanned "
                        + "AND o.scheduledAt <= :latest AND o.modality IN :kinds AND o.id > :after ORDER BY o.id", RadiologyOrder.class).setParameter("after", after)
                .setParameter("notScanned", List.of(RadiologyOrder.Status.ORDERED, RadiologyOrder.Status.SCHEDULED))
                .setParameter("latest", now.minusMinutes(MINUTES_UNTIL_ARRIVAL)).setParameter("kinds", KINDS.keySet()).getResultList();
        List<Study> studies;
        try {
            Path store = Paths.get(storeFolder);
            // "D:/dicom-store" is no complete path on a Mac or on Linux and would end up inside the program folder
            if (!store.isAbsolute()) throw new IOException("DICOM_STORE_DIR has to be a complete path");
            studies = scans.parallelStream().map(o -> save(o, store)).toList();
        } catch (IOException | RuntimeException | InternalError | LinkageError e) {
            log.warn("The demo data has no radiology images, the image store \"{}\" cannot be used: {}", storeFolder, e.toString());
            return 0;
        }
        // Not through the entity: that would mark all orders as changed today
        for (Study s : studies)
            em.createQuery("UPDATE RadiologyOrder o SET o.studyInstanceUid = :uid, o.studyPath = :folder, o.imageCount = :images, o.imagesArrivedAt = :at WHERE o.id = :id")
                    .setParameter("uid", s.uid()).setParameter("folder", s.folder().toString()).setParameter("images", s.images())
                    .setParameter("at", s.arrivedAt()).setParameter("id", s.orderId()).executeUpdate();
        return studies.size();
    }

    private static Study save(RadiologyOrder o, Path store) {
        String uid = UIDUtils.createUID();
        Path folder = store.resolve(uid);
        List<BufferedImage> pictures = DemoPictures.of(o.getModality(), o.getProcedure(), o.getId());
        Attributes about = describe(o, uid);
        try {
            Files.createDirectories(folder);
            for (int i = 0; i < pictures.size(); i++) {
                String number = uid + ".1." + (101 + i);      // three digits: the viewer shows the images in the order of their file names
                about.setString(Tag.SOPInstanceUID, VR.UI, number);
                about.setInt(Tag.InstanceNumber, VR.IS, i + 1);
                addPixels(about, pictures.get(i), "CT Scan".equals(o.getModality()));
                try (DicomOutputStream out = new DicomOutputStream(folder.resolve(number + ".dcm").toFile())) {
                    out.writeDataset(about.createFileMetaInformation(UID.ExplicitVRLittleEndian), about);
                }
            }
        } catch (IOException e) {
            throw new UncheckedIOException(e);
        }
        return new Study(o.getId(), uid, folder, pictures.size(), o.getScheduledAt().plusMinutes(MINUTES_UNTIL_ARRIVAL));
    }

    private static Attributes describe(RadiologyOrder o, String uid) {
        Patient p = o.getPatient();
        Kind kind = KINDS.get(o.getModality());
        Attributes a = new Attributes();
        a.setString(Tag.SpecificCharacterSet, VR.CS, "ISO_IR 192");
        a.setString(Tag.ImageType, VR.CS, "DERIVED", "SECONDARY");
        a.setString(Tag.ImageComments, VR.LT, "Artificial sample image. Not from a patient.");
        a.setString(Tag.Manufacturer, VR.LO, "Joe HIS demo data");
        a.setString(Tag.SOPClassUID, VR.UI, kind.storage());
        a.setString(Tag.Modality, VR.CS, kind.code());
        a.setString(Tag.StudyInstanceUID, VR.UI, uid);
        a.setString(Tag.SeriesInstanceUID, VR.UI, uid + ".1");
        a.setInt(Tag.SeriesNumber, VR.IS, 1);
        a.setString(Tag.StudyDate, VR.DA, DATE.format(o.getScheduledAt()));
        a.setString(Tag.StudyTime, VR.TM, TIME.format(o.getScheduledAt()));
        a.setString(Tag.StudyDescription, VR.LO, o.getProcedure());
        a.setString(Tag.AccessionNumber, VR.SH, o.getOrderNumber().replace("RAD-", ""));     // the standard allows 16 characters
        a.setString(Tag.PatientName, VR.PN, p.getLastName() + "^" + p.getFirstName());
        a.setString(Tag.PatientID, VR.LO, p.getMrn());
        a.setString(Tag.PatientSex, VR.CS, "FEMALE".equals(p.getGender()) ? "F" : "MALE".equals(p.getGender()) ? "M" : "O");
        if (p.getDateOfBirth() != null) a.setString(Tag.PatientBirthDate, VR.DA, DATE.format(p.getDateOfBirth()));
        return a;
    }

    /** CT values are stored in Hounsfield units plus 1024, so that the soft tissue window of the viewer fits. Everything else has 256 shades. */
    private static void addPixels(Attributes a, BufferedImage picture, boolean ct) {
        int w = picture.getWidth(), h = picture.getHeight(), size = ct ? 2 : 1;
        byte[] pixels = new byte[w * h * size];
        for (int i = 0; i < w * h; i++) {
            int gray = picture.getRGB(i % w, i / w) & 0xFF;
            if (!ct) { pixels[i] = (byte) gray; continue; }
            int value = 1024 + (gray < 12 ? -1000 + gray * 72 : gray > 240 ? 216 + (gray - 240) * 45 : gray * 400 / 255 - 160);     // air, bone, soft tissue
            pixels[2 * i] = (byte) value;
            pixels[2 * i + 1] = (byte) (value >> 8);
        }
        a.setInt(Tag.SamplesPerPixel, VR.US, 1);
        a.setString(Tag.PhotometricInterpretation, VR.CS, "MONOCHROME2");
        a.setInt(Tag.Rows, VR.US, h);
        a.setInt(Tag.Columns, VR.US, w);
        a.setInt(Tag.BitsAllocated, VR.US, 8 * size);
        a.setInt(Tag.BitsStored, VR.US, ct ? 12 : 8);
        a.setInt(Tag.HighBit, VR.US, ct ? 11 : 7);
        a.setInt(Tag.PixelRepresentation, VR.US, 0);
        a.setString(Tag.WindowCenter, VR.DS, ct ? "40" : "128");
        a.setString(Tag.WindowWidth, VR.DS, ct ? "400" : "256");
        if (ct) {
            a.setString(Tag.RescaleIntercept, VR.DS, "-1024");
            a.setString(Tag.RescaleSlope, VR.DS, "1");
            a.setString(Tag.RescaleType, VR.LO, "HU");
        }
        a.setBytes(Tag.PixelData, ct ? VR.OW : VR.OB, pixels);
    }
}
