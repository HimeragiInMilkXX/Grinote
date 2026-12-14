export function PhaseCountPicker({ count, onChange, name }: {
    count: number;
    onChange: (count: number) => void;
    name: string;
}) {
    return (
        <fieldset className="flex flex-wrap gap-3">
            <legend className="mb-2 text-sm font-medium">作成するフェーズの数</legend>
            {[1, 2, 3].map(number => (
                <label key={number} className="flex items-center gap-2 rounded-md border px-3 py-1.5 text-sm">
                    <input type="radio" name={name} value={number} checked={count === number} onChange={() => onChange(number)}/>
                    {number}件
                </label>
            ))}
        </fieldset>
    );
}
