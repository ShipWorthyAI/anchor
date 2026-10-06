import type { AnchorConfig } from "@shipworthy/anchor";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useRef, useState } from "react";
import { toast } from "sonner";

import { Button } from "@/frontend/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/frontend/components/ui/dialog";
import { Field, FieldLabel } from "@/frontend/components/ui/field";
import { Input } from "@/frontend/components/ui/input";
import { client } from "@/frontend/lib/orpc";
import { refreshTrayMenu } from "@/frontend/lib/tray";

import { LayoutContents } from "./AnchorLayoutDetails";

export function NewAnchorDialog({
  layout,
  onClose,
}: {
  layout: AnchorConfig;
  onClose: () => void;
}) {
  const [name, setName] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);
  const queryClient = useQueryClient();
  const saveMutation = useMutation({
    mutationFn: async () =>
      client.orpc.anchors.create({
        name: name.trim(),
        monitors: layout.monitors,
        windows: layout.windows,
      }),
    onError: (error: Error) => {
      toast.error(error.message);
    },
    onSuccess: async (anchor) => {
      toast.success(`Saved ${anchor.name}.`);
      onClose();
      await queryClient.invalidateQueries();
      await refreshTrayMenu();
    },
  });
  const appsCount = new Set(layout.windows.map((window) => window.appName))
    .size;
  const close = () => {
    if (!saveMutation.isPending) {
      onClose();
    }
  };

  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) {
          close();
        }
      }}
    >
      <DialogContent
        className="flex max-h-[90vh] flex-col sm:max-w-2xl"
        showCloseButton={!saveMutation.isPending}
        onOpenAutoFocus={(event) => {
          event.preventDefault();
          inputRef.current?.focus();
        }}
      >
        <DialogHeader>
          <DialogTitle>Save a new anchor</DialogTitle>
          <DialogDescription>
            Name this window layout to save it for later.
          </DialogDescription>
        </DialogHeader>
        <form
          className="flex min-h-0 flex-col gap-4"
          onSubmit={(event) => {
            event.preventDefault();
            if (name.trim() && !saveMutation.isPending) {
              saveMutation.mutate();
            }
          }}
        >
          <Field>
            <FieldLabel htmlFor="new-anchor-name">Anchor name</FieldLabel>
            <Input
              id="new-anchor-name"
              ref={inputRef}
              value={name}
              onChange={(event) => {
                setName(event.target.value);
              }}
              placeholder="Home or Office"
              disabled={saveMutation.isPending}
              required
            />
          </Field>
          <div className="flex flex-wrap gap-4 text-sm">
            <span>
              {layout.monitors.length}{" "}
              {layout.monitors.length === 1 ? "monitor" : "monitors"}
            </span>
            <span>
              {appsCount} {appsCount === 1 ? "app" : "apps"}
            </span>
            <span>
              {layout.windows.length}{" "}
              {layout.windows.length === 1 ? "window" : "windows"}
            </span>
          </div>
          <div className="min-h-0 overflow-y-auto">
            <LayoutContents anchor={layout} />
          </div>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              disabled={saveMutation.isPending}
              onClick={close}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              disabled={!name.trim() || saveMutation.isPending}
            >
              {saveMutation.isPending ? "Saving…" : "Save"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
