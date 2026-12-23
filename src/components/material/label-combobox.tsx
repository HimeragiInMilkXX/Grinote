"use client"

import { useEffect, useMemo, useState } from "react"
import { useAtomValue } from "jotai"
import { getMaterialsExistingFilterableColumnValues } from "@/app/project/[projectId]/(ready)/materials/serverActions"
import { materialListVersionAtom } from "@/atoms/material_atoms"
import {
  Combobox,
  ComboboxContent,
  ComboboxEmpty,
  ComboboxInput,
  ComboboxItem,
  ComboboxList,
} from "@/components/ui/combobox"

/** The label of a material without one (stored as ""). */
export const UNCATEGORIZED_LABEL = "未分類"

/** What the list shows for a stored label. */
export const labelText = ( label: string | null | undefined ) => ( label ?? "" ) === "" ? UNCATEGORIZED_LABEL : label as string

type Option = { value: string; text: string; create?: boolean }

/**
 * Label / category field of the material forms: pick the project's existing labels or 未分類,
 * or type a new one (it is offered as 「xxx」を追加, and typing alone already sets it).
 */
export default function LabelCombobox( { projectId, value, onChange, id, invalid, className }: {
  projectId: string
  value: string
  onChange: ( value: string ) => void
  id?: string
  invalid?: boolean
  /** classes of the field (restyle only) */
  className?: string
} ) {

  const version = useAtomValue( materialListVersionAtom )
  const [ existing, setExisting ] = useState<string[]>( [] )
  const [ input, setInput ] = useState( labelText( value ) )

  useEffect( () => {

    let cancelled = false
    getMaterialsExistingFilterableColumnValues( projectId )
      .then( res => { if( !cancelled ) setExisting( res.label.filter( l => typeof l === "string" && l.trim() !== "" ) ) } )
      .catch( () => { /* the field still works as free text */ } )
    return () => { cancelled = true }

  }, [ projectId, version ] )

  // follow the form (reset when the dialog opens, queue item switches)
  useEffect( () => { setInput( labelText( value ) ) }, [ value ] )

  const typed = input.trim()

  const options = useMemo<Option[]>( () => {

    const all: Option[] = [ { value: "", text: UNCATEGORIZED_LABEL }, ...[ ...new Set( existing ) ].map( l => ( { value: l, text: l } ) ) ]
    // the text is empty or exactly an existing label (just picked): show everything; otherwise filter by what's typed
    const known = all.some( o => o.text === typed )
    const filtered = typed === "" || known ? all : all.filter( o => o.text.toLowerCase().includes( typed.toLowerCase() ) )

    return typed !== "" && !known ? [ ...filtered, { value: typed, text: `「${typed}」を追加`, create: true } ] : filtered

  }, [ existing, typed ] )

  const selected = options.find( o => o.value === value && !o.create ) ?? ( value !== "" ? { value, text: value } : options[ 0 ] )

  return (
    <Combobox<Option>
      items={options}
      value={selected}
      inputValue={input}
      filter={null}
      itemToStringLabel={ o => o.create ? o.value : o.text }
      isItemEqualToValue={ ( a, b ) => a.value === b.value }
      onValueChange={ o => {

        if( !o ) return
        onChange( o.value )
        setInput( labelText( o.value ) )

      } }
      onInputValueChange={ text => {

        setInput( text )
        // typing already sets the label; "未分類" typed out is the empty label
        const t = text.trim()
        onChange( t === UNCATEGORIZED_LABEL ? "" : t )

      } }
    >
      <ComboboxInput id={id} className={className} placeholder="ラベルを選ぶか、新しく入力" aria-invalid={invalid} autoComplete="off"/>
      <ComboboxContent>
        <ComboboxEmpty> 候補がありません </ComboboxEmpty>
        <ComboboxList>
          { ( o: Option ) => (
            <ComboboxItem key={`${o.create ? "new:" : ""}${o.value}`} value={o}>
              {o.text}
            </ComboboxItem>
          ) }
        </ComboboxList>
      </ComboboxContent>
    </Combobox>
  )

}
