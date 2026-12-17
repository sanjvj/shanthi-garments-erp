import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { toast } from "sonner";

type Props = {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  userId: string;
  userName: string;
  hasPin: boolean;
};

export function SetPinDialog({ open, onOpenChange, userId, userName, hasPin }: Props) {
  const qc = useQueryClient();
  const [pin, setPin] = useState("");
  const [confirm, setConfirm] = useState("");

  const setPinMut = useMutation({
    mutationFn: async (newPin: string) => {
      // @ts-ignore rpc
      const { error } = await supabase.rpc("qe_admin_set_pin", { _user_id: userId, _pin: newPin });
      if (error) throw error;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["qe_pin_status"] });
      toast.success("PIN updated");
      onOpenChange(false);
      setPin(""); setConfirm("");
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const clearPinMut = useMutation({
    mutationFn: async () => {
      // @ts-ignore rpc
      const { error } = await supabase.rpc("qe_admin_clear_pin", { _user_id: userId });
      if (error) throw error;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["qe_pin_status"] });
      toast.success("PIN cleared");
      onOpenChange(false);
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const valid = /^[0-9]{4}$/.test(pin) && pin === confirm;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-sm">
        <DialogHeader>
          <DialogTitle>{hasPin ? "Change" : "Set"} Quick Entry PIN</DialogTitle>
        </DialogHeader>
        <div className="space-y-3 py-2">
          <p className="text-xs text-muted-foreground">
            For <strong>{userName}</strong>. They will use this 4-digit PIN to sign in at{" "}
            <code className="rounded bg-muted px-1">/quick-entry</code>.
          </p>
          <div className="space-y-1.5">
            <Label htmlFor="pin">New PIN (4 digits)</Label>
            <Input
              id="pin"
              inputMode="numeric"
              maxLength={4}
              value={pin}
              onChange={(e) => setPin(e.target.value.replace(/\D/g, "").slice(0, 4))}
              placeholder="••••"
              autoFocus
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="confirm">Confirm PIN</Label>
            <Input
              id="confirm"
              inputMode="numeric"
              maxLength={4}
              value={confirm}
              onChange={(e) => setConfirm(e.target.value.replace(/\D/g, "").slice(0, 4))}
              placeholder="••••"
            />
          </div>
          <div className="flex flex-wrap justify-end gap-2 pt-2">
            {hasPin && (
              <Button
                variant="outline"
                onClick={() => clearPinMut.mutate()}
                disabled={clearPinMut.isPending}
                className="mr-auto text-destructive"
              >
                Clear PIN
              </Button>
            )}
            <Button variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button>
            <Button
              onClick={() => setPinMut.mutate(pin)}
              disabled={!valid || setPinMut.isPending}
            >
              {setPinMut.isPending ? "Saving…" : "Save PIN"}
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
