"use client"

import TaskRewardBreakdownCard from "@/components/project/task-complete/task-reward-breakdown";
import { Button } from "@/components/ui/button";
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import type { TaskRewardBreakdown } from "@/lib/rewards/breakdown";

/** Figma `Dialog / Task / RewardBreakdown`: opened from the ⋮ of the XP chip on the task complete page. */
export default function RewardBreakdownDialog( { breakdown, open, onOpenChange }: { breakdown: TaskRewardBreakdown; open: boolean; onOpenChange: ( open: boolean ) => void } ) {

    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
            <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-[34rem]">
                <DialogHeader>
                    <DialogTitle>獲得XPの内訳</DialogTitle>
                    <DialogDescription className="text-white/70">基本XPに各ボーナスの倍率を掛けて、最後に一度だけ四捨五入します</DialogDescription>
                </DialogHeader>
                <TaskRewardBreakdownCard breakdown={breakdown}/>
                <DialogFooter>
                    <DialogClose render={<Button size="modal" variant="secondary"/>}>閉じる</DialogClose>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );

}
