package com.joe.his.demo;

import java.awt.AlphaComposite;
import java.awt.BasicStroke;
import java.awt.Color;
import java.awt.Font;
import java.awt.Graphics2D;
import java.awt.RenderingHints;
import java.awt.Shape;
import java.awt.geom.AffineTransform;
import java.awt.geom.Ellipse2D;
import java.awt.geom.Path2D;
import java.awt.image.BufferedImage;
import java.awt.image.ConvolveOp;
import java.awt.image.Kernel;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;
import java.util.Random;
import java.util.function.DoubleFunction;

/**
 * Draws artificial X-ray, CT, MRI and ultrasound pictures out of simple shapes, so that the viewer has something to show.
 * None of them comes from a patient, and each one says so. Positions and sizes are percent of the picture.
 */
final class DemoPictures {

    private static final int XRAY = 640, SLICE = 320, SOUND = 560, SLICES = 12;

    private final Random random;
    private final String procedure;

    private DemoPictures(String procedure, long seed) {
        this.procedure = procedure;
        this.random = new Random(seed);
    }

    /** One picture for an X-ray, two for an ultrasound, a stack of slices for CT and MRI. Always the same for the same seed. */
    static List<BufferedImage> of(String modality, String procedure, long seed) {
        DemoPictures p = new DemoPictures(procedure, seed);
        return switch (modality) {
            case "CT Scan" -> p.slices(p.is("brain", "head") ? z -> p.head(z, false) : z -> p.trunk(z, p.is("chest", "hrct")));
            case "MRI" -> p.slices(z -> p.head(z, true));
            case "Ultrasound" -> List.of(p.sound(false), p.sound(true));
            default -> List.of(p.xray());
        };
    }

    private boolean is(String... words) { return Arrays.stream(words).anyMatch(procedure.toLowerCase()::contains); }

    // ── X-ray ─────────────────────────────────────────────────────────────────

    private BufferedImage xray() {
        Sheet s = new Sheet(XRAY, 10);
        if (is("knee")) knee(s);
        else if (is("pelvis", "hip")) pelvis(s);
        else if (is("spine")) spine(s);
        else if (is("hand", "wrist")) hand(s);
        else if (is("foot", "ankle")) foot(s);
        else chest(s);
        return finish(s.blur(3), 5);
    }

    private static void chest(Sheet s) {
        s.ink(105, 1).area(43, -4, 57, -4, 78, 9, 97, 20, 92, 45, 90, 104, 10, 104, 8, 45, 3, 20, 22, 9);
        s.ink(38, 1).area(44, 14, 32, 12, 20, 28, 15, 55, 14, 77, 28, 71, 42, 78, 45, 50).area(56, 14, 68, 12, 80, 28, 85, 55, 86, 80, 72, 76, 60, 78, 55, 50);
        s.ink(178, 0.8).area(47, 42, 56, 41, 67, 57, 75, 72, 69, 81, 45, 81, 41, 66);                       // heart
        for (int i = 0; i < 9; i++) {                                                                        // ribs
            double y = 13 + i * 7.6;
            s.ink(255, 0.13).line(2.4, 46, y, 26, y - 3, 13, y + 13).line(2.4, 54, y, 74, y - 3, 87, y + 13);
        }
        s.ink(255, 0.32).line(2.4, 47, 17, 30, 12, 11, 15).line(2.4, 53, 17, 70, 12, 89, 15);                // clavicles
        s.ink(255, 0.28).line(7, 50, -4, 50, 104);
        for (int i = 0; i < 13; i++) s.ink(0, 0.16).line(0.8, 46.5, i * 8, 53.5, i * 8);
        s.ink(182, 0.95).area(9, 106, 14, 79, 28, 71, 42, 79, 50, 82, 60, 80, 73, 77, 86, 82, 91, 106);      // below the diaphragm
        s.ink(255, 0.8).text("L", 90, 9, 6);
    }

    private static void knee(Sheet s) {
        s.ink(72, 1).area(28, -5, 72, -5, 75, 45, 69, 105, 31, 105, 25, 45);
        s.ink(192, 0.9).area(40, -5, 60, -5, 60, 26, 71, 38, 69, 50, 57, 53, 50, 48, 43, 53, 31, 50, 29, 38, 40, 26);   // femur
        s.ink(188, 0.9).area(29, 57, 44, 56, 50, 57.5, 56, 56, 71, 57, 69, 67, 60, 78, 58, 105, 42, 105, 40, 78, 31, 67); // tibia
        s.ink(165, 0.85).area(71, 67, 77, 69, 75, 105, 70, 105);                                                          // fibula
        s.ink(60, 0.35).line(8, 50, -5, 50, 22).line(6, 50, 84, 50, 105);
        s.ink(255, 0.17).oval(50, 35, 19, 19, 0);                                                                         // kneecap
        s.ink(255, 0.8).text("L", 88, 9, 6);
    }

    private static void pelvis(Sheet s) {
        s.ink(80, 1).area(8, -5, 92, -5, 99, 50, 96, 105, 4, 105, 1, 50);
        s.ink(176, 0.8).oval(27, 35, 30, 46, -24).oval(73, 35, 30, 46, 24);                    // iliac wings
        s.ink(80, 0.55).oval(50, 58, 36, 28, 0);
        s.ink(205, 0.6).area(39, 28, 61, 28, 57, 50, 50, 64, 43, 50);                          // sacrum
        for (int i = 0; i < 2; i++) s.ink(205, 0.75).box(50, 6 + i * 13, 20, 10, 0);
        s.ink(195, 0.9).ring(37, 78, 19, 17, 20, 4.5).ring(63, 78, 19, 17, -20, 4.5);
        for (int side = -1; side <= 1; side += 2) {                                            // thigh bones
            s.ink(190, 0.95).line(8, 50 + side * 31, 66, 50 + side * 38, 76, 50 + side * 38, 105).oval(50 + side * 40, 70, 9, 13, 0);
            s.ink(214, 1).oval(50 + side * 29, 63, 13, 13, 0);
        }
        s.ink(255, 0.8).text("L", 92, 9, 6);
    }

    private static void spine(Sheet s) {
        s.ink(74, 1).area(10, -5, 88, -5, 92, 50, 88, 105, 14, 105, 6, 50);
        for (int i = 0; i < 6; i++) {
            double y = 7 + i * 14.6, bend = Math.sin((i + 0.6) / 5.5 * Math.PI), x = 52 - 9 * bend, turn = 14 * (i - 2.4) / 2.4;
            s.ink(150, 0.55).oval(x + 25, y + 4, 17, 7, 22 + turn).line(3, x + 11, y + 1, x + 18, y + 3);
            s.ink(186, 0.95).box(x, y, 23, 11, turn);
            s.ink(232, 0.7).frame(x, y, 23, 11, turn, 0.9);
        }
        s.ink(178, 0.9).area(45, 91, 69, 88, 82, 105, 60, 107);
    }

    private static void hand(Sheet s) {
        double[][] tips = {{9, 47, 35, 80}, {30, 9, 42, 71}, {47, 4, 49, 70}, {63, 9, 55, 71}, {79, 22, 61, 73}};
        s.ink(52, 1).area(33, 84, 34, 60, 50, 52, 66, 60, 68, 84, 62, 105, 38, 105);
        for (double[] f : tips) s.ink(52, 1).line(9.5, f[0], f[1], f[2], f[3]);
        for (int k = 0; k < tips.length; k++) {
            double[] f = tips[k], cuts = k == 0 ? new double[] {0, 0.27, 0.6, 1} : new double[] {0, 0.15, 0.32, 0.56, 1};
            for (int i = 0; i + 1 < cuts.length; i++)
                s.bone(f[0] + (f[2] - f[0]) * (cuts[i] + 0.012), f[1] + (f[3] - f[1]) * (cuts[i] + 0.012), f[0] + (f[2] - f[0]) * (cuts[i + 1] - 0.012), f[1] + (f[3] - f[1]) * (cuts[i + 1] - 0.012), 2.4 + i * 0.35);
        }
        for (double[] c : new double[][] {{40, 78}, {46, 76.5}, {52, 77}, {58, 78}, {42, 83.5}, {48.5, 83}, {55, 83.5}}) s.ink(186, 0.9).oval(c[0], c[1], 6.4, 5.8, 0);
        s.bone(44, 90, 43, 110, 9);
        s.bone(58, 90, 59, 110, 5.5);
        s.ink(255, 0.8).text("R", 88, 9, 6);
    }

    private static void foot(Sheet s) {
        s.ink(56, 1).area(33, -5, 67, -5, 66, 45, 84, 62, 82, 84, 40, 86, 3, 92, 2, 82, 25, 64, 34, 45);
        s.bone(55, -6, 54, 50, 5.5);
        s.bone(46, -6, 46, 46, 13);
        s.ink(190, 0.92).oval(47, 57, 25, 13, 6).oval(66, 72, 33, 17, 14).oval(33, 63, 10, 12, -20).oval(26, 68, 9, 11, -20).oval(40, 70, 12, 9, 10);
        s.bone(24, 72, 11, 81, 4.6);
        s.bone(26, 76, 13, 84, 4);
        s.bone(9, 82, 4, 85, 3.6);
        s.ink(255, 0.8).text("L", 88, 9, 6);
    }

    // ── CT and MRI ────────────────────────────────────────────────────────────

    /** z goes from -1 at the lowest slice to 1 at the highest. */
    private List<BufferedImage> slices(DoubleFunction<BufferedImage> slice) {
        List<BufferedImage> all = new ArrayList<>();
        for (int i = 0; i < SLICES; i++) all.add(slice.apply(-1 + 2.0 * i / (SLICES - 1)));
        return all;
    }

    private BufferedImage head(double z, boolean mri) {
        Sheet s = new Sheet(SLICE, 0);
        double k = Math.sqrt(1 - 0.62 * z * z), w = 70 * k, h = 86 * k;
        s.ink(mri ? 205 : 90, 1).oval(50, 50, w + 6, h + 6, 0).ink(mri ? 18 : 255, 1).oval(50, 50, w + 1.5, h + 1.5, 0);   // scalp, skull
        s.ink(mri ? 118 : 124, 1).oval(50, 50, w - 5, h - 5, 0);
        s.ink(mri ? 168 : 132, mri ? 0.75 : 0.5).oval(50 - w * 0.2, 50, w * 0.3, h * 0.68, 0).oval(50 + w * 0.2, 50, w * 0.3, h * 0.68, 0);
        for (int i = 0; i < 34; i++) {                                                                                     // folds of the brain
            double a = i / 34.0 * 2 * Math.PI + random.nextDouble() * 0.1, in = 0.62 + random.nextDouble() * 0.14, x = Math.cos(a), y = Math.sin(a), turn = random.nextDouble() * 5 - 2.5;
            s.ink(mri ? 45 : 98, mri ? 0.7 : 0.6).line(mri ? 0.9 : 0.8, 50 + x * (w - 6) / 2, 50 + y * (h - 6) / 2, 50 + x * w * 0.41 + turn, 50 + y * h * 0.41 + turn, 50 + x * w * in / 2, 50 + y * h * in / 2);
        }
        s.ink(mri ? 60 : 150, 0.6).line(0.8, 50, 52 - h / 2, 50, 50 + h / 2 - 3);
        if (Math.abs(z - 0.1) < 0.5) {                                                                                     // ventricles
            double big = 1 - Math.abs(z - 0.1) * 1.3;
            s.ink(mri ? 28 : 86, 1).oval(45, 40, 5.5 * big, 20 * big, 14).oval(55, 40, 5.5 * big, 20 * big, -14).oval(41, 61, 4.5 * big, 15 * big, -20).oval(59, 61, 4.5 * big, 15 * big, 20);
        }
        if (z < -0.55) {                                                                                                   // skull base
            s.ink(mri ? 25 : 255, 0.9).area(27, 44, 45, 52, 45, 58, 25, 56).area(73, 44, 55, 52, 55, 58, 75, 56);
            s.ink(mri ? 150 : 128, 1).oval(50, 58, 12, 11, 0);
        }
        return finish(s.blur(1), mri ? 6 : 5);
    }

    private BufferedImage trunk(double z, boolean chest) {
        Sheet s = new Sheet(SLICE, 0);
        s.ink(64, 1).oval(50, 47, 94, 66, 0).ink(136, 1).oval(50, 47, 87, 59, 0).ink(chest ? 136 : 96, 1).oval(50, 44, 76, 47, 0);
        if (chest) {
            double k = 1 - 0.35 * Math.max(0, z);
            s.ink(4, 1).oval(29, 46, 32 * k, 45 * k, 6).oval(71, 46, 32 * k, 45 * k, -6);
            for (int i = 0; i < 46; i++) {
                double a = random.nextDouble() * 2 * Math.PI, r = Math.sqrt(random.nextDouble()) * 0.44, x = (i % 2 == 0 ? 29 : 71) + Math.cos(a) * 32 * k * r, d = 0.5 + random.nextDouble();
                s.ink(150, 0.8).oval(x, 46 + Math.sin(a) * 45 * k * r, d, d, 0);
            }
            if (z < 0.35) s.ink(150, 1).oval(55, 40, 33, 25, 25); else s.ink(152, 1).oval(50, 41, 17, 13, 10).ink(4, 1).oval(50, 47, 4.5, 4.5, 0);
            s.ink(255, 1).oval(50, 20, 9, 2.6, 0);
        } else {
            if (z > 0) s.ink(152, 1).area(14, 40, 30, 24, 54, 27, 48, 42, 32, 58, 17, 56).ink(158, 1).oval(82, 45, 9, 17, 12);         // liver, spleen
            if (Math.abs(z - 0.1) < 0.55) for (int side = -1; side <= 1; side += 2)
                s.ink(154, 1).oval(50 + side * 23, 56, 13, 17, side * -28).ink(80, 1).oval(50 + side * 20, 56.5, 5, 8, side * -28);     // kidneys
            if (z < -0.6) s.ink(116, 1).oval(50, 38, 32, 22, 0).ink(255, 1).oval(20, 52, 9, 22, 24).oval(80, 52, 9, 22, -24);            // bladder, pelvic bones
            for (int i = 0; i < 9; i++) {                                                                                                // bowel
                double x = 28 + random.nextDouble() * 44, y = 26 + random.nextDouble() * 18, d = 6 + random.nextDouble() * 5;
                if (z < 0.5 && z > -0.6) s.ink(140, 1).oval(x, y, d, d * 0.8, 0).ink(i % 3 == 0 ? 2 : 112, 1).oval(x, y, d * 0.55, d * 0.4, 0);
            }
            s.ink(142, 1).oval(41, 60, 9, 11, 0).oval(59, 60, 9, 11, 0);
        }
        if (chest || z > 0.2) for (int i = 0; i < 14; i++) {                                                                             // ribs
            double a = (i + 0.5 + z) / 14 * 2 * Math.PI;
            if (Math.sin(a) > -0.85) s.ink(255, 1).oval(50 + Math.cos(a) * 41, 47 + Math.sin(a) * 27.5, 6, 2.4, Math.toDegrees(Math.atan2(27.5 * Math.cos(a), -41 * Math.sin(a))));
        }
        s.ink(156, 1).oval(47, 53, 5, 5, 0).ink(255, 1).oval(50, 61.5, 13, 10.5, 0).line(2.4, 50, 66, 50, 75).line(2, 40, 67, 50, 68, 60, 67).ink(110, 1).oval(50, 68, 4, 3.4, 0); // aorta, spine
        s.ink(90, 1).line(0.8, 4, 82, 30, 86, 70, 86, 96, 82);                                                                           // table
        return finish(s.blur(1), 5);
    }

    // ── Ultrasound ────────────────────────────────────────────────────────────

    private BufferedImage sound(boolean second) {
        Sheet s = new Sheet(SOUND, 92);
        boolean flat = is("thyroid", "doppler");
        if (second) s.g.translate(4, 3);
        if (is("echo")) {
            s.ink(150, 1).area(50, 14, 72, 36, 76, 66, 62, 84, 38, 84, 24, 66, 28, 36).ink(8, 1).oval(59, 42, 17, 34, -8).oval(40, 45, 13, 28, 10).oval(61, 70, 18, 16, 0).oval(39, 70, 16, 15, 0);
            s.ink(225, 1).line(1.2, 50, 58, 57, second ? 52 : 59, 69, 58).line(1.1, 32, 58, 40, second ? 53 : 59, 48, 58);
        } else if (is("obst")) {
            s.ink(9, 1).oval(50, 54, 78, 56, 0).ink(105, 1).oval(68, 60, 34, 22, 14).ink(56, 1).oval(38, 50, 27, 24, 0).ink(228, 1).ring(38, 50, 27, 24, 0, 1.6).line(0.8, 26, 50, 50, 50);
            for (int i = 0; i < 12; i++) s.ink(220, 1).oval(53 + i * 2.6, 52 + Math.sin(i / 3.5) * 2, 1.4, 1.4, 0);
            s.ink(130, 1).line(4, 74, 66, 66, 76, 54, 74).line(3.4, 55, 62, 47, 68, 41, 64);
        } else if (is("pelvis")) {
            s.ink(6, 1).oval(50, 32, 44, 22, 0).ink(118, 1).oval(50, 60, 40, 25, -8).ink(200, 1).line(2, 36, 62, 50, 60, 63, 57).ink(45, 1).oval(23, 62, 11, 9, 0).oval(78, 60, 11, 9, 0);
        } else if (is("thyroid")) {
            s.ink(70, 1).box(50, 12, 100, 16, 0).ink(142, 1).oval(28, 42, 32, 30, 10).oval(72, 42, 32, 30, -10).box(50, 34, 26, 9, 0).ink(235, 1).line(1.6, 41, 47, 50, 41, 59, 47).ink(14, 1).area(42, 48, 50, 43, 58, 48, 60, 104, 40, 104);
            s.ink(8, 1).oval(9, 50, 13, 13, 0).oval(91, 50, 13, 13, 0);
        } else if (is("doppler")) {
            s.ink(8, 1).line(13, -5, 40, 50, 42, 105, 38).line(9, -5, 64, 50, 62, 105, 66).ink(215, 1).line(1.2, -5, 33, 50, 35, 105, 31).line(1.2, -5, 47, 50, 49, 105, 45).line(1, -5, 59, 50, 57, 105, 61).line(1, -5, 69, 50, 67, 105, 71);
        } else {
            s.ink(235, 1).line(1.8, 12, 78, 34, 90, 60, 92, 88, 80).ink(74, 1).oval(63, 60, 36, 19, -16).ink(178, 1).oval(63, 60, 22, 7, -16);  // diaphragm, kidney
            s.ink(6, 1).oval(33, 44, 21, 10, 28).ink(12, 1).line(2.6, 44, 26, 56, 34, 70, 34);                                                 // gall bladder, vein
        }
        speckle(s.image, flat);
        return finish(s, 2);
    }

    /** The grain of an ultrasound picture, darker with the depth. Without "flat" only a fan is left of the picture. */
    private void speckle(BufferedImage image, boolean flat) {
        int n = image.getWidth();
        double[] grain = new double[n * n];
        for (int i = 0; i < grain.length; i++) grain[i] = random.nextDouble();
        for (int y = 0; y < n; y++) for (int x = 0; x < n; x++) {
            double sum = 0;
            for (int d = -2; d <= 2; d++) sum += grain[y * n + Math.min(n - 1, Math.max(0, x + d))] + grain[Math.min(n - 1, Math.max(0, y + d / 2)) * n + x];
            double depth = (double) y / n, dx = (x - n / 2.0) / n, dy = depth + 0.09, far = Math.hypot(dx, dy);
            boolean inside = flat ? Math.abs(dx) < 0.44 && depth > 0.05 && depth < 0.94 : Math.abs(Math.atan2(dx, dy)) < 0.72 && far > 0.16 && far < 1.0;
            int gray = inside ? (int) Math.min(255, (image.getRGB(x, y) & 0xFF) * Math.pow(sum / 5, 2.2) * (1.25 - 0.55 * depth)) : 0;
            image.setRGB(x, y, gray * 0x010101);
        }
    }

    // ── All pictures ──────────────────────────────────────────────────────────

    private BufferedImage finish(Sheet s, double noise) {
        BufferedImage image = s.image;
        for (int y = 0; y < s.size; y++) for (int x = 0; x < s.size; x++) {
            int gray = image.getRGB(x, y) & 0xFF;
            if (gray > 0 && gray < 255) image.setRGB(x, y, (int) Math.max(1, Math.min(254, gray + random.nextGaussian() * noise)) * 0x010101);
        }
        s.g.setTransform(AffineTransform.getScaleInstance(s.size / 100.0, s.size / 100.0));
        s.ink(0, 0.55).box(50, 97.2, 101, 6, 0).ink(225, 1).text("SAMPLE IMAGE - NOT A REAL PATIENT", 50, 98.3, 3.1);
        s.g.dispose();
        return image;
    }

    /** A sheet for drawing in percent: first the ink, then the shapes. */
    private static final class Sheet {
        final int size;
        final BufferedImage image;
        final Graphics2D g;

        Sheet(int size, int background) {
            this.size = size;
            image = new BufferedImage(size, size, BufferedImage.TYPE_INT_RGB);
            g = image.createGraphics();
            g.setRenderingHint(RenderingHints.KEY_ANTIALIASING, RenderingHints.VALUE_ANTIALIAS_ON);
            g.scale(size / 100.0, size / 100.0);
            ink(background, 1).box(50, 50, 110, 110, 0);
        }

        Sheet ink(int gray, double cover) {
            g.setComposite(AlphaComposite.SrcOver.derive((float) cover));
            g.setColor(new Color(gray, gray, gray));
            return this;
        }

        Sheet oval(double x, double y, double w, double h, double turn) { return fill(new Ellipse2D.Double(x - w / 2, y - h / 2, w, h), x, y, turn); }

        Sheet box(double x, double y, double w, double h, double turn) { return fill(rounded(x, y, w, h), x, y, turn); }

        Sheet ring(double x, double y, double w, double h, double turn, double line) { return draw(new Ellipse2D.Double(x - w / 2, y - h / 2, w, h), x, y, turn, line); }

        Sheet frame(double x, double y, double w, double h, double turn, double line) { return draw(rounded(x, y, w, h), x, y, turn, line); }

        /** A smooth line through the points x, y, x, y … */
        Sheet line(double width, double... points) { return draw(smooth(false, points), 0, 0, 0, width); }

        /** A filled shape with a smooth outline through the points. */
        Sheet area(double... points) { return fill(smooth(true, points), 0, 0, 0); }

        /** A long bone: thick ends, a dense border and a lighter inside. */
        void bone(double x1, double y1, double x2, double y2, double w) {
            ink(200, 0.95).line(w, x1, y1, x2, y2).oval(x1, y1, w * 1.35, w * 1.25, 0).oval(x2, y2, w * 1.35, w * 1.25, 0);
            double cx = (x2 - x1) * 0.18, cy = (y2 - y1) * 0.18;
            ink(120, 0.6).line(w * 0.4, x1 + cx, y1 + cy, x2 - cx, y2 - cy);
        }

        void text(String text, double x, double y, double height) {
            g.setFont(new Font(Font.SANS_SERIF, Font.BOLD, 1).deriveFont((float) height));
            g.drawString(text, (float) (x - g.getFontMetrics().getStringBounds(text, g).getWidth() / 2), (float) y);
        }

        Sheet blur(int radius) {
            int k = radius * 2 + 1;
            float[] weights = new float[k * k];
            float sum = 0;
            for (int i = 0; i < weights.length; i++) sum += weights[i] = (float) Math.exp(-(Math.pow(i % k - radius, 2) + Math.pow(i / k - radius, 2)) / (radius * radius));
            for (int i = 0; i < weights.length; i++) weights[i] /= sum;
            BufferedImage copy = new BufferedImage(size, size, BufferedImage.TYPE_INT_RGB);
            copy.setData(image.getData());
            new ConvolveOp(new Kernel(k, k, weights), ConvolveOp.EDGE_NO_OP, null).filter(copy, image);
            return this;
        }

        private static Shape rounded(double x, double y, double w, double h) {
            return new java.awt.geom.RoundRectangle2D.Double(x - w / 2, y - h / 2, w, h, Math.min(w, h) * 0.35, Math.min(w, h) * 0.35);
        }

        private Sheet fill(Shape shape, double x, double y, double turn) {
            g.fill(AffineTransform.getRotateInstance(Math.toRadians(turn), x, y).createTransformedShape(shape));
            return this;
        }

        private Sheet draw(Shape shape, double x, double y, double turn, double width) {
            g.setStroke(new BasicStroke((float) width, BasicStroke.CAP_ROUND, BasicStroke.JOIN_ROUND));
            g.draw(AffineTransform.getRotateInstance(Math.toRadians(turn), x, y).createTransformedShape(shape));
            return this;
        }

        private static Shape smooth(boolean closed, double... p) {
            int n = p.length / 2;
            Path2D path = new Path2D.Double();
            path.moveTo(p[0], p[1]);
            for (int i = 0; i < (closed ? n : n - 1); i++) {
                int a = near(i - 1, n, closed) * 2, b = i * 2, c = near(i + 1, n, closed) * 2, d = near(i + 2, n, closed) * 2;
                path.curveTo(p[b] + (p[c] - p[a]) / 6, p[b + 1] + (p[c + 1] - p[a + 1]) / 6, p[c] - (p[d] - p[b]) / 6, p[c + 1] - (p[d + 1] - p[b + 1]) / 6, p[c], p[c + 1]);
            }
            if (closed) path.closePath();
            return path;
        }

        private static int near(int i, int n, boolean closed) { return closed ? Math.floorMod(i, n) : Math.max(0, Math.min(n - 1, i)); }
    }
}
