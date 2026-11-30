/**
 * Adapted from ink-select-input (https://github.com/vadimdemedes/ink-select-input)
 *
 * MIT License
 * Copyright (c) Vadim Demedes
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

import { isDeepStrictEqual } from "node:util";

import { Box, Text, useInput } from "ink";
import React, { useCallback, useEffect, useRef, useState } from "react";
import type { FC } from "react";

export interface Item<V> {
  key?: string;
  label: string;
  value: V;
}

interface Props<V> {
  /**
   * Items to display in a list. Each item must be an object and have `label` and `value` props, it may also optionally have a `key` prop.
   * If no `key` prop is provided, `value` will be used as the item key.
   */
  readonly items?: Item<V>[];

  /**
   * Listen to user's input. Useful in case there are multiple input components at the same time and input must be "routed" to a specific component.
   *
   * @default true
   */
  readonly isFocused?: boolean;

  /**
   * Index of initially-selected item in `items` array.
   *
   * @default 0
   */
  readonly initialIndex?: number;

  /**
   * Number of items to display.
   */
  readonly limit?: number;

  /**
   * Custom component to override the default indicator component.
   */
  readonly indicatorComponent?: FC<{ isSelected: boolean }>;

  /**
   * Custom component to override the default item component.
   */
  readonly itemComponent?: FC<{ isSelected: boolean; label: string }>;

  /**
   * Function to call when user selects an item. Item object is passed to that function as an argument.
   */
  readonly onSelect?: (item: Item<V>) => void;

  /**
   * Function to call when user highlights an item. Item object is passed to that function as an argument.
   */
  readonly onHighlight?: (item: Item<V>) => void;
}

const EMPTY_ITEMS: never[] = [];

function rotateArray<T>(array: readonly T[], steps: number): T[] {
  if (!Array.isArray(array)) {
    throw new TypeError(`Expected an array, got \`${typeof array}\`.`);
  }

  if (!Number.isSafeInteger(steps)) {
    throw new TypeError(
      `The \`steps\` parameter must be an integer, got ${steps}.`
    );
  }

  const { length } = array;
  if (length === 0) {
    return [...array];
  }

  const normalizedSteps = ((steps % length) + length) % length;
  if (normalizedSteps === 0) {
    return [...array];
  }

  return [
    ...array.slice(-normalizedSteps),
    ...array.slice(0, -normalizedSteps),
  ];
}

function getVisibleItems<V>(
  items: Item<V>[],
  rotateIndex: number,
  limit: number,
  hasLimit: boolean
): Item<V>[] {
  if (!hasLimit) {
    return items;
  }

  return rotateArray(items, rotateIndex).slice(0, limit);
}

function getInitialSelectedIndex(
  initialIndex: number,
  lastVisibleIndex: number
): number {
  if (!initialIndex) {
    return 0;
  }

  if (initialIndex > lastVisibleIndex) {
    return lastVisibleIndex;
  }

  return initialIndex;
}

function Indicator({ isSelected }: { isSelected: boolean }) {
  return (
    <Box>{isSelected ? <Text color="blue">👉</Text> : <Text>{"  "}</Text>}</Box>
  );
}

function DefaultItem({
  isSelected,
  label,
}: {
  isSelected: boolean;
  label: string;
}) {
  return <Text underline={isSelected}>{`  ${label}`}</Text>;
}

export function SelectInput<V>({
  items = EMPTY_ITEMS,
  isFocused = true,
  initialIndex = 0,
  indicatorComponent = Indicator,
  itemComponent = DefaultItem,
  limit: customLimit,
  onSelect,
  onHighlight,
}: Props<V>) {
  const hasLimit =
    typeof customLimit === "number" && items.length > customLimit;
  const limit = hasLimit ? Math.min(customLimit, items.length) : items.length;
  const lastVisibleIndex = limit - 1;
  const [rotateIndex, setRotateIndex] = useState(
    initialIndex > lastVisibleIndex ? lastVisibleIndex - initialIndex : 0
  );
  const [selectedIndex, setSelectedIndex] = useState(
    getInitialSelectedIndex(initialIndex, lastVisibleIndex)
  );
  const previousItems = useRef<Item<V>[]>(items);

  useEffect(() => {
    if (
      !isDeepStrictEqual(
        previousItems.current.map((item) => item.value),
        items.map((item) => item.value)
      )
    ) {
      setRotateIndex(0);
      setSelectedIndex(0);
    }

    previousItems.current = items;
  }, [items]);

  const highlightItem = useCallback(
    (nextRotateIndex: number, nextSelectedIndex: number) => {
      if (typeof onHighlight !== "function") {
        return;
      }

      const visibleItems = getVisibleItems(
        items,
        nextRotateIndex,
        limit,
        hasLimit
      );
      onHighlight(visibleItems[nextSelectedIndex]!);
    },
    [hasLimit, items, limit, onHighlight]
  );

  useInput(
    useCallback(
      (input, key) => {
        if (input === "k" || key.upArrow) {
          const maxIndex = (hasLimit ? limit : items.length) - 1;
          const atFirstIndex = selectedIndex === 0;
          const nextIndex = hasLimit ? selectedIndex : maxIndex;
          const nextRotateIndex = atFirstIndex ? rotateIndex + 1 : rotateIndex;
          const nextSelectedIndex = atFirstIndex
            ? nextIndex
            : selectedIndex - 1;

          setRotateIndex(nextRotateIndex);
          setSelectedIndex(nextSelectedIndex);
          highlightItem(nextRotateIndex, nextSelectedIndex);
        }

        if (input === "j" || key.downArrow) {
          const atLastIndex =
            selectedIndex === (hasLimit ? limit : items.length) - 1;
          const nextIndex = hasLimit ? selectedIndex : 0;
          const nextRotateIndex = atLastIndex ? rotateIndex - 1 : rotateIndex;
          const nextSelectedIndex = atLastIndex ? nextIndex : selectedIndex + 1;

          setRotateIndex(nextRotateIndex);
          setSelectedIndex(nextSelectedIndex);
          highlightItem(nextRotateIndex, nextSelectedIndex);
        }

        // Enable selection directly from number keys.
        if (/^[1-9]$/.test(input)) {
          const targetIndex = Math.trunc(Number(input)) - 1;
          const visibleItems = getVisibleItems(
            items,
            rotateIndex,
            limit,
            hasLimit
          );

          if (targetIndex >= 0 && targetIndex < visibleItems.length) {
            const selectedItem = visibleItems[targetIndex];
            if (selectedItem) {
              onSelect?.(selectedItem);
            }
          }
        }

        if (key.return) {
          const visibleItems = getVisibleItems(
            items,
            rotateIndex,
            limit,
            hasLimit
          );

          if (typeof onSelect === "function") {
            onSelect(visibleItems[selectedIndex]!);
          }
        }
      },
      [
        hasLimit,
        highlightItem,
        items,
        limit,
        onSelect,
        rotateIndex,
        selectedIndex,
      ]
    ),
    { isActive: isFocused }
  );

  const slicedItems = getVisibleItems(items, rotateIndex, limit, hasLimit);

  return (
    <Box flexDirection="column">
      {slicedItems.map((item, index) => {
        const isSelected = index === selectedIndex;

        return (
          <Box key={item.key ?? item.label}>
            {React.createElement(indicatorComponent, { isSelected })}
            {React.createElement(itemComponent, { ...item, isSelected })}
          </Box>
        );
      })}
    </Box>
  );
}
