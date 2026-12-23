import { cn } from "@/lib/utils";

/** Figma `Row / PhaseCountPicker` (`2228:8373`): compact chip picker (1件 / 2件 / 3件). */
export function PhaseCountPicker( { count, onChange, name, label = "追加する件数：" }: {
    count: number;
    onChange: ( count: number ) => void;
    name: string;
    label?: string;
} ) {

    return (
        <fieldset className="flex flex-wrap items-center gap-2">
            <legend className="sr-only">{label}</legend>
            <span aria-hidden className="text-xs font-medium text-white/85">{label}</span>
            { [ 1, 2, 3 ].map( number => {
                const selected = count === number;
                return (
                    <label
                        key={number}
                        className={cn(
                            "cursor-pointer rounded-[6px] px-3.5 py-1.5 text-xs font-semibold text-white transition-colors has-[:focus-visible]:ring-3 has-[:focus-visible]:ring-ring/50",
                            selected ? "bg-teal" : "bg-selected hover:bg-surface-control",
                        )}
                    >
                        <input
                            type="radio"
                            name={name}
                            value={number}
                            checked={selected}
                            onChange={() => onChange( number )}
                            className="sr-only"
                        />
                        {number}件
                    </label>
                );
            } ) }
        </fieldset>
    );

}
