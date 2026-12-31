package com.joe.his.service.reports;

import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;

/** One page of figures for the management. The page draws every report from this form, and saves its tables as files. */
public class Report {

    /** How a value is written. DAY, WEEK and MONTH are dates; WEEK and MONTH name the first day. */
    public enum Type { TEXT, NUMBER, DECIMAL, PERCENT, MONEY, MINUTES, DAYS, DAY, WEEK, MONTH }

    /** COLUMNS and LINES run along the time (the first column is a date, or an hour as text), BARS compare names. Each of them is shown as a table as well. */
    public enum Form { COLUMNS, LINES, BARS, TABLE }

    /**
     * @param before the same value for the period of the same length just before, or null
     * @param better UP or DOWN when it is good that the value rises or falls, or null
     */
    public record Figure(String label, Number value, Type type, Number before, String better, String hint) {}

    public record Column(String title, Type type) {}

    /** @param note how it is counted */
    public record Block(String title, String note, Form form, List<Column> columns, List<List<Object>> rows, boolean wide) {}

    private final List<Figure> figures = new ArrayList<>();
    private final List<Block> blocks = new ArrayList<>();

    public List<Figure> getFigures() { return figures; }

    public List<Block> getBlocks() { return blocks; }

    Report figure(String label, Number value, Type type, Number before, String better, String hint) {
        figures.add(new Figure(label, value, type, before, better, hint));
        return this;
    }

    Report block(String title, String note, Form form, List<Column> columns, List<List<Object>> rows) { return add(title, note, form, columns, rows, false); }

    /** One that needs the whole width of the page. */
    Report wide(String title, String note, Form form, List<Column> columns, List<List<Object>> rows) { return add(title, note, form, columns, rows, true); }

    private Report add(String title, String note, Form form, List<Column> columns, List<List<Object>> rows, boolean wide) {
        blocks.add(new Block(title, note, form, columns, rows, wide));
        return this;
    }

    static Column text(String title) { return new Column(title, Type.TEXT); }

    static Column number(String title) { return new Column(title, Type.NUMBER); }

    static Column of(String title, Type type) { return new Column(title, type); }

    static List<Column> columns(Column... list) { return List.of(list); }

    /** A row may hold empty cells, which List.of does not allow. */
    static List<Object> row(Object... cells) { return Arrays.asList(cells); }
}
