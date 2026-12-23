'use client'

import React, { useState, useEffect, useId } from 'react'
import { ChainedCommands, Editor } from '@tiptap/core'
import Control from './Control'
import Separator from './Separater'
import {
    Bold, Italic, Underline, Strikethrough, Code,
    Heading1, Heading2, Heading3, Heading4, Heading5, Heading6, Heading,
    List, ListOrdered, AlignLeft, AlignCenter, AlignRight, AlignJustify,
    Subscript as SubscriptIcon, Superscript as SuperscriptIcon,
    Quote, Link as LinkIcon, Image, Table, Undo, Redo,
    ALargeSmall, ChevronDown, SquareCode, LucideIcon
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Icon } from '@iconify/react'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '../ui/dropdown-menu'
import { uploadEmbeddedImage } from '../../app/project/[projectId]/(ready)/materials/serverActions'
import { HexAlphaColorPicker } from "react-colorful";
import PopoverSimplfied from '../miscellaneous/popover'

type Command = ( chain: ChainedCommands ) => ChainedCommands

const FONT_SIZES = [ 8, 10, 12, 14, 16, 18, 24, 36 ]
const LINE_HEIGHTS = [ "1", "1.5", "2", "2.5", "3" ]
const HEADINGS: { level: 1 | 2 | 3 | 4 | 5 | 6, icon: LucideIcon }[] = [
    { level: 1, icon: Heading1 },
    { level: 2, icon: Heading2 },
    { level: 3, icon: Heading3 },
    { level: 4, icon: Heading4 },
    { level: 5, icon: Heading5 },
    { level: 6, icon: Heading6 },
]
const ALIGNMENTS: { value: 'left' | 'center' | 'right' | 'justify', title: string, icon: LucideIcon }[] = [
    { value: 'left', title: '左揃え', icon: AlignLeft },
    { value: 'center', title: '中央揃え', icon: AlignCenter },
    { value: 'right', title: '右揃え', icon: AlignRight },
    { value: 'justify', title: '両端揃え', icon: AlignJustify },
]

const dropdownItemClass = "cursor-pointer px-2 py-1 hover:bg-accent rounded"
const dropdownTriggerClass = "flex h-9 min-w-9 items-center justify-center gap-1 bg-transparent px-2 text-white hover:bg-surface-control"

/** Popover with a color picker and a reset button; the trigger draws an icon with a colored underline. */
const ColorPickerPopover = ( { color, onChange, label, children }: { color: string, onChange: ( color: string ) => void, label: string, children: React.ReactNode } ) => (
    <PopoverSimplfied

        trigger={
            <Button variant="outline" size="icon" title={label} aria-label={label} className="size-9 rounded-none border-0 bg-transparent p-0 text-white hover:bg-surface-control hover:text-white">
                <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M4 22h16" stroke={color} strokeWidth="4"/>
                    {children}
                </svg>
            </Button>
        }

        content={
            <div className='flex flex-col gap-1.5'>
                <HexAlphaColorPicker color={color} onChange={onChange}/>
                <Button variant="ghost" className="text-left" onClick={() => onChange("")}> 色をリセット </Button>
            </div>
        }

    />
)

interface ToolbarContentsProps {
    editor: Editor
    material_id: number
}

export default function ToolbarContents({ editor, material_id }: ToolbarContentsProps) {

    // unique per editor so several editors can be mounted at once
    const imageInputId = useId()

    // Run a focused, chained editor command
    const run = ( command: Command ) => command( editor.chain().focus() ).run()

    function setColor(color: string) {
        run( c => color ? c.setColor(color) : c.unsetColor() )
    }

    function setHighlight(color: string) {
        run( c => color ? c.setBackgroundColor(color) : c.unsetBackgroundColor() )
    }

    function setLink() {
        const url = prompt('リンクのURLを入力してください')
        if (url) run( c => c.setLink({ href: url }) )
    }

    function onImageUpload(e: React.ChangeEvent<HTMLInputElement>) {
        const file = e.target.files?.[0]
        if (!file) return

        uploadEmbeddedImage(material_id, file).then((res) => run( c => c.setImage({ src: res }) ))
        e.target.value = ""
    }

    const [currentColor, setCurrentColor] = useState<string>("#ffffff")
    const [currentHighlight, setCurrentHighlight] = useState<string>("#FFFFFF")

    // Sync active color and highlight states with Tiptap selection/transactions
    useEffect(() => {
        if (!editor) return

        const updateColor = () => {
            const textStyle = editor.getAttributes("textStyle")
            setCurrentColor(textStyle.color ?? "#ffffff")
            setCurrentHighlight(textStyle.backgroundColor ?? "#FFFFFF")
        }

        updateColor() // initial
        editor.on("selectionUpdate", updateColor)
        editor.on("transaction", updateColor)

        return () => {
            editor.off("selectionUpdate", updateColor)
            editor.off("transaction", updateColor)
        }
    }, [editor])

    return (
        <div className="relative flex w-full flex-wrap items-center gap-x-1.5 gap-y-1 py-1.5">

            <div className="flex flex-wrap items-center gap-y-1">

                {/* Group 1: Basic Formatting & Font Controls */}
                <div className="flex items-center gap-1.5">
                    <Control editorKey="bold" editor={editor} onChange={() => run( c => c.toggleBold() )} title="太字">
                        <Bold className="w-4 h-4" />
                    </Control>
                    <Control editorKey="italic" editor={editor} onChange={() => run( c => c.toggleItalic() )} title="斜体">
                        <Italic className="w-4 h-4" />
                    </Control>
                    <Control editorKey="underline" editor={editor} onChange={() => run( c => c.toggleUnderline() )} title="下線">
                        <Underline className="w-4 h-4" />
                    </Control>
                    <Control editorKey="strike" editor={editor} onChange={() => run( c => c.toggleStrike() )} title="取り消し線">
                        <Strikethrough className="w-4 h-4" />
                    </Control>

                    {/* Font Size Dropdown */}
                    <DropdownMenu>
                        <DropdownMenuTrigger className={dropdownTriggerClass} title="文字サイズ" aria-label="文字サイズ">
                            <ALargeSmall className="w-4 h-4" /><ChevronDown className="w-3 h-3" />
                        </DropdownMenuTrigger>
                        <DropdownMenuContent className="flex flex-col gap-1.5 bg-popover p-3 px-4.5 border border-line shadow-md rounded-md z-50">
                            <DropdownMenuItem className={dropdownItemClass} onClick={() => run( c => c.unsetFontSize() )}> 指定なし </DropdownMenuItem>
                            { FONT_SIZES.map( size => (
                                <DropdownMenuItem key={size} className={dropdownItemClass} onClick={() => run( c => c.setFontSize(`${size}px`) )}> {size} </DropdownMenuItem>
                            ))}
                        </DropdownMenuContent>
                    </DropdownMenu>

                    {/* Text Color Picker */}
                    <ColorPickerPopover color={currentColor} onChange={setColor} label="文字色">
                        <path d="m6 16 6-12 6 12"/>
                        <path d="M8 12h8"/>
                    </ColorPickerPopover>

                    {/* Highlight Picker */}
                    <ColorPickerPopover color={currentHighlight} onChange={setHighlight} label="背景色">
                        <g transform="scale(0.85)">
                            <path d="m9 11-6 6v3h9l3-3"/>
                            <path d="m22 12-4.6 4.6a2 2 0 0 1-2.8 0l-5.2-5.2a2 2 0 0 1 0-2.8L14 4"/>
                        </g>
                    </ColorPickerPopover>

                    {/* Heading Dropdown */}
                    <DropdownMenu>
                        <DropdownMenuTrigger className={dropdownTriggerClass} title="見出し" aria-label="見出し">
                            <Heading className="w-4 h-4" /><ChevronDown className="w-3 h-3" />
                        </DropdownMenuTrigger>
                        <DropdownMenuContent className="flex bg-popover p-2 border border-line shadow-md rounded-md z-50 gap-1">
                            { HEADINGS.map( ( { level, icon: HeadingIcon } ) => (
                                <DropdownMenuItem key={level} className="cursor-pointer p-1 hover:bg-accent rounded" onClick={() => run( c => c.toggleHeading({ level }) )}> <HeadingIcon className="w-4 h-4" /> </DropdownMenuItem>
                            ))}
                        </DropdownMenuContent>
                    </DropdownMenu>

                </div>

                <Separator />

                {/* Group 2: Lists, Alignments & Line Heights */}
                <div className="flex items-center gap-1.5">

                    <DropdownMenu>
                        <DropdownMenuTrigger className={dropdownTriggerClass} title="リスト" aria-label="リスト">
                            <List className="w-4 h-4" /><ChevronDown className="w-3 h-3" />
                        </DropdownMenuTrigger>
                        <DropdownMenuContent className="flex flex-col gap-1.5 bg-popover p-3 border border-line shadow-md rounded-md z-50">
                            <DropdownMenuItem onClick={() => run( c => c.toggleBulletList() )} className="flex gap-3 cursor-pointer items-center p-1 hover:bg-accent rounded"><List className="w-4 h-4" /> 箇条書き</DropdownMenuItem>
                            <DropdownMenuItem onClick={() => run( c => c.toggleOrderedList() )} className="flex gap-3 cursor-pointer items-center p-1 hover:bg-accent rounded"><ListOrdered className="w-4 h-4" /> 番号付き</DropdownMenuItem>
                        </DropdownMenuContent>
                    </DropdownMenu>

                    { ALIGNMENTS.map( ( { value, title, icon: AlignIcon } ) => (
                        <Control key={value} editorKey={{ textAlign: value }} editor={editor} title={title} onChange={() => run( c => c.setTextAlign(value) )}> <AlignIcon className="w-4 h-4" /> </Control>
                    ))}

                    <DropdownMenu>
                        <DropdownMenuTrigger className="flex h-9 min-w-9 items-center justify-center bg-transparent px-2 text-white hover:bg-surface-control" title="行間" aria-label="行間">
                            <Icon icon="tabler:line-height" width={20} height={20} />
                        </DropdownMenuTrigger>
                        <DropdownMenuContent className="flex flex-col gap-1 bg-popover p-3 border border-line shadow-md rounded-md z-50 max-h-48 overflow-y-auto">
                            <DropdownMenuItem className={dropdownItemClass} onClick={() => run( c => c.unsetLineHeight() )}> 指定なし </DropdownMenuItem>
                            { LINE_HEIGHTS.map( lineHeight => (
                                <DropdownMenuItem key={lineHeight} className={dropdownItemClass} onClick={() => run( c => c.toggleTextStyle({ lineHeight }) )}> { Number(lineHeight) * 100 }% </DropdownMenuItem>
                            ))}
                        </DropdownMenuContent>
                    </DropdownMenu>

                </div>

                <Separator />

                {/* Group 3: Subscript, Superscript & Blockquote */}
                <div className="flex items-center gap-1.5">
                    <Control editorKey="subscript" editor={editor} onChange={() => run( c => c.toggleSubscript() )} title="下付き文字"> <SubscriptIcon className="w-4 h-4" /> </Control>
                    <Control editorKey="superscript" editor={editor} onChange={() => run( c => c.toggleSuperscript() )} title="上付き文字"> <SuperscriptIcon className="w-4 h-4" /> </Control>
                    <Control editorKey="blockquote" editor={editor} onChange={() => run( c => c.toggleBlockquote() )} title="引用"> <Quote className="w-4 h-4" /> </Control>
                </div>

            </div>

            {/* Bottom Row Controls */}
            <Separator />
            <div className="flex flex-wrap gap-1.5 items-center">
                <Button variant="outline" size="icon" title="リンク" aria-label="リンク" className="size-9 rounded-none border-0 bg-transparent p-0 text-white hover:bg-surface-control hover:text-white" onClick={setLink}> <LinkIcon className="w-4 h-4" /> </Button>

                <Button variant="outline" size="icon" className="size-9 rounded-none border-0 bg-transparent p-0 text-white hover:bg-surface-control hover:text-white">
                    <label htmlFor={imageInputId} className="cursor-pointer" title="画像を挿入" aria-label="画像を挿入"><Image className="w-4 h-4" /></label>
                </Button>
                <input type="file" accept="image/*" onChange={onImageUpload} hidden name="image" id={imageInputId}/>

                <Control editorKey="codeBlock" editor={editor} onChange={() => run( c => c.toggleCodeBlock() )} title="コードブロック"> <SquareCode className="w-4 h-4" /> </Control>
                <Control editorKey="code" editor={editor} onChange={() => run( c => c.toggleCode() )} title="コード"> <Code className="w-4 h-4" /> </Control>

                <Button variant="outline" size="icon" title="表を挿入" aria-label="表を挿入" className="size-9 rounded-none border-0 bg-transparent p-0 text-white hover:bg-surface-control hover:text-white" onClick={() => run( c => c.insertTable({ rows: 3, cols: 3, withHeaderRow: true }) )}> <Table className="w-4 h-4" /> </Button>

                <Button variant="outline" size="icon" title="元に戻す" aria-label="元に戻す" className="size-9 rounded-none border-0 bg-transparent p-0 text-white hover:bg-surface-control hover:text-white" onClick={() => run( c => c.undo() )}> <Undo className="w-4 h-4" /> </Button>
                <Button variant="outline" size="icon" title="やり直す" aria-label="やり直す" className="size-9 rounded-none border-0 bg-transparent p-0 text-white hover:bg-surface-control hover:text-white" onClick={() => run( c => c.redo() )}> <Redo className="w-4 h-4" /> </Button>
            </div>

        </div>
    )
}
