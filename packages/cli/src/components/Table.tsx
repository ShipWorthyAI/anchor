/**
 * Adapted from ink-table (https://github.com/maticzav/ink-table)
 *
 * MIT License
 * Copyright (c) Matic Zavadlal
 *
 * Permission is hereby granted, free of charge, to any person obtaining a copy
 * of this software and associated documentation files (the "Software"), to deal
 * in the Software without restriction, including without limitation the rights
 * to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
 * copies of the Software, and to permit persons to whom the Software is
 * furnished to do so, subject to the following conditions:
 *
 * The above copyright notice and this permission notice shall be included in all
 * copies or substantial portions of the Software.
 *
 * THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
 * IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
 * FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
 * AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
 * LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
 * OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
 * SOFTWARE.
 */

import { Box, Text } from "ink";
import React from "react";

/* Table */

type Scalar = string | number | boolean | null | undefined;

type ScalarDict = Record<string, Scalar>;

export type CellProps = React.PropsWithChildren<{ column: number }>;

export interface TableProps<T extends ScalarDict> {
  /**
   * List of values (rows).
   */
  data: T[];
  /**
   * Columns that we should display in the table.
   */
  columns: (keyof T)[];
  /**
   * Cell padding.
   */
  padding: number;
  /**
   * Header component.
   */
  header: (props: React.PropsWithChildren) => React.JSX.Element;
  /**
   * Component used to render a cell in the table.
   */
  cell: (props: CellProps) => React.JSX.Element;
  /**
   * Component used to render the skeleton of the table.
   */
  skeleton: (props: React.PropsWithChildren) => React.JSX.Element;
}

/**
 * Renders the header of a table.
 */
export function Header(props: React.PropsWithChildren) {
  return (
    <Text bold color="blue">
      {props.children}
    </Text>
  );
}

/**
 * Renders a cell in the table.
 */
export function Cell(props: CellProps) {
  return <Text>{props.children}</Text>;
}

/**
 * Redners the scaffold of the table.
 */
export function Skeleton(props: React.PropsWithChildren) {
  return <Text bold>{props.children}</Text>;
}

interface RowConfig {
  /**
   * Component used to render cells.
   */
  cell: (props: CellProps) => React.JSX.Element;
  /**
   * Tells the padding of each cell.
   */
  padding: number;
  /**
   * Component used to render skeleton in the row.
   */
  skeleton: {
    component: (props: React.PropsWithChildren) => React.JSX.Element;
    /**
     * Characters used in skeleton.
     *    |             |
     * (left)-(line)-(cross)-(line)-(right)
     *    |             |
     */
    left: string;
    right: string;
    cross: string;
    line: string;
  };
}

interface Column<T> {
  key: string;
  column: keyof T;
  width: number;
}

interface RowProps<T extends ScalarDict> {
  key: string;
  data: Partial<T>;
  columns: Column<T>[];
}

/**
 * Intersperses a list of elements with another element.
 */
function intersperse<T, I>(
  intersperser: (index: number) => I,
  elements: T[]
): (T | I)[] {
  // Intersparse by reducing from left.
  const interspersed: (T | I)[] = elements.reduce<(T | I)[]>(
    (acc, element, index) => {
      // Only add element if it's the first one.
      if (acc.length === 0) {
        return [element];
      }
      // Add the intersparser as well otherwise.
      acc.push(intersperser(index), element);
      return acc;
    },
    []
  );

  return interspersed;
}

/**
 * Constructs a Row element from the configuration.
 */
function row<T extends ScalarDict>(
  config: RowConfig
): (props: RowProps<T>) => React.JSX.Element {
  /* This is a component builder. We return a function. */

  const { skeleton } = config;

  /* Row */
  return (props) => (
    <Box flexDirection="row">
      {/* Left */}
      <skeleton.component>{skeleton.left}</skeleton.component>
      {/* Data */}
      {...intersperse(
        (i) => {
          const key = `${props.key}-hseparator-${i}`;

          // The horizontal separator.
          return (
            <skeleton.component key={key}>{skeleton.cross}</skeleton.component>
          );
        },

        // Values.
        props.columns.map((column, colI) => {
          // content
          const value = props.data[column.column];

          if (value === undefined || value === null) {
            const key = `${props.key}-empty-${column.key}`;

            return (
              <config.cell key={key} column={colI}>
                {skeleton.line.repeat(column.width)}
              </config.cell>
            );
          }
          const key = `${props.key}-cell-${column.key}`;

          // margins
          const ml = config.padding;
          const mr = column.width - String(value).length - config.padding;

          return (
            /* prettier-ignore */
            <config.cell key={key} column={colI}>
              {`${skeleton.line.repeat(ml)}${String(value)}${skeleton.line.repeat(mr)}`}
            </config.cell>
          );
        })
      )}
      {/* Right */}
      <skeleton.component>{skeleton.right}</skeleton.component>
    </Box>
  );
}

/* Table */

export default class Table<T extends ScalarDict> extends React.Component<
  Pick<TableProps<T>, "data"> & Partial<TableProps<T>>
> {
  /* Config */

  /**
   * Merges provided configuration with defaults.
   */
  getConfig(): TableProps<T> {
    return {
      cell: this.props.cell || Cell,
      columns: this.props.columns || this.getDataKeys(),
      data: this.props.data,
      header: this.props.header || Header,
      padding: this.props.padding || 1,
      skeleton: this.props.skeleton || Skeleton,
    };
  }

  /**
   * Gets all keyes used in data by traversing through the data.
   */
  getDataKeys(): (keyof T)[] {
    const keys = new Set<keyof T>();

    // Collect all the keys.
    for (const data of this.props.data) {
      for (const key in data) {
        if (Object.hasOwn(data, key)) {
          keys.add(key);
        }
      }
    }

    return [...keys];
  }

  /**
   * Calculates the width of each column by finding
   * the longest value in a cell of a particular column.
   *
   * Returns a list of column names and their widths.
   */
  getColumns(): Column<T>[] {
    const { columns, padding } = this.getConfig();

    const widths: Column<T>[] = columns.map((key) => {
      const header = String(key).length;
      /* Get the width of each cell in the column */
      const cellWidths = this.props.data.map((rowData) => {
        const value = rowData[key];

        if (value === undefined || value === null) {
          return 0;
        }
        return String(value).length;
      });

      const width = Math.max(...cellWidths, header) + padding * 2;

      /* Construct a cell */
      return {
        column: key,
        key: String(key),
        width,
      };
    });

    return widths;
  }

  /**
   * Returns a (data) row representing the headings.
   */
  getHeadings(): Partial<T> {
    const { columns } = this.getConfig();

    const headings: Partial<T> = columns.reduce<Partial<T>>((acc, column) => {
      acc[column] = column as T[keyof T];
      return acc;
    }, {});

    return headings;
  }

  /* Rendering utilities */

  // The top most line in the table.
  header = row<T>({
    cell: this.getConfig().skeleton,
    padding: this.getConfig().padding,
    skeleton: {
      component: this.getConfig().skeleton,
      // chars
      line: "─",
      left: "┌",
      right: "┐",
      cross: "┬",
    },
  });

  // The line with column names.
  heading = row<T>({
    cell: this.getConfig().header,
    padding: this.getConfig().padding,
    skeleton: {
      component: this.getConfig().skeleton,
      // chars
      line: " ",
      left: "│",
      right: "│",
      cross: "│",
    },
  });

  // The line that separates rows.
  separator = row<T>({
    cell: this.getConfig().skeleton,
    padding: this.getConfig().padding,
    skeleton: {
      component: this.getConfig().skeleton,
      // chars
      line: "─",
      left: "├",
      right: "┤",
      cross: "┼",
    },
  });

  // The row with the data.
  data = row<T>({
    cell: this.getConfig().cell,
    padding: this.getConfig().padding,
    skeleton: {
      component: this.getConfig().skeleton,
      // chars
      line: " ",
      left: "│",
      right: "│",
      cross: "│",
    },
  });

  // The bottom most line of the table.
  footer = row<T>({
    cell: this.getConfig().skeleton,
    padding: this.getConfig().padding,
    skeleton: {
      component: this.getConfig().skeleton,
      // chars
      line: "─",
      left: "└",
      right: "┘",
      cross: "┴",
    },
  });

  /* Render */

  override render() {
    /* Data */
    const columns = this.getColumns();
    const headings = this.getHeadings();

    /**
     * Render the table line by line.
     */
    return (
      <Box flexDirection="column">
        {/* Header */}
        {this.header({ columns, data: {}, key: "header" })}
        {this.heading({ columns, data: headings, key: "heading" })}
        {/* Data */}
        {this.props.data.map((rowData, index) => {
          // Calculate the hash of the row based on its value and position
          const key = `row-${Bun.hash(JSON.stringify(rowData)).toString()}-${index}`;

          // Construct a row.
          return (
            <Box flexDirection="column" key={key}>
              {this.separator({ columns, data: {}, key: `separator-${key}` })}
              {this.data({ columns, data: rowData, key: `data-${key}` })}
            </Box>
          );
        })}
        {/* Footer */}
        {this.footer({ columns, data: {}, key: "footer" })}
      </Box>
    );
  }
}
