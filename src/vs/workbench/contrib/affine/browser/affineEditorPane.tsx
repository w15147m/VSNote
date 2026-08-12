import { EditorPane } from 'vs/workbench/browser/parts/editor/editorPane';
import { ITelemetryService } from 'vs/platform/telemetry/common/telemetry';
import { IThemeService } from 'vs/platform/theme/common/themeService';
import { isDark } from 'vs/platform/theme/common/theme';
import { IStorageService } from 'vs/platform/storage/common/storage';
import { IEditorGroup } from 'vs/workbench/services/editor/common/editorGroupsService';
import { EditorInput } from 'vs/workbench/common/editor/editorInput';
import { IEditorOpenContext } from 'vs/workbench/common/editor';
import { CancellationToken } from 'vs/base/common/cancellation';
import { IFileService } from 'vs/platform/files/common/files';
import * as React from 'react';
import { createRoot, Root } from 'react-dom/client';
import { AffineEditorInput } from './affineEditorInput';
import { VSBuffer } from 'vs/base/common/buffer';

interface Block {
	id: string;
	type: 'paragraph' | 'h1' | 'h2' | 'h3' | 'h4' | 'bullet' | 'number' | 'check' | 'code' | 'quote' | 'callout' | 'divider' | 'table' | 'equation';
	content: string;
	checked?: boolean;
	align?: 'left' | 'center' | 'right';
}

export class AffineEditorPane extends EditorPane {
	static readonly ID: string = 'workbench.editors.affineEditor';
	private reactRoot?: Root;
	private container?: HTMLElement;

	constructor(
		group: IEditorGroup,
		@ITelemetryService telemetryService: ITelemetryService,
		@IThemeService themeService: IThemeService,
		@IStorageService storageService: IStorageService,
		@IFileService private readonly fileService: IFileService
	) {
		super(AffineEditorPane.ID, group, telemetryService, themeService, storageService);
	}

	protected override createEditor(parent: HTMLElement): void {
		this.container = document.createElement('div');
		this.container.style.width = '100%';
		this.container.style.height = '100%';
		this.container.style.display = 'flex';
		this.container.style.flexDirection = 'column';
		parent.appendChild(this.container);
		this.reactRoot = createRoot(this.container);
	}

	override async setInput(
		input: EditorInput,
		options: any,
		context: IEditorOpenContext,
		token: CancellationToken
	): Promise<void> {
		await super.setInput(input, options, context, token);

		if (input instanceof AffineEditorInput) {
			let rawMarkdown = '';
			try {
				const fileContent = await this.fileService.readFile(input.resource);
				rawMarkdown = fileContent.value.toString();
			} catch (e) {
				console.error('[AFFiNE] Failed to read markdown file', e);
			}

			const parseMarkdown = (text: string): Block[] => {
				const lines = text.split('\n');
				if (lines.length === 0 || (lines.length === 1 && !lines[0])) {
					return [{ id: '1', type: 'paragraph', content: '' }];
				}
				return lines.map((line, idx) => {
					let type: Block['type'] = 'paragraph';
					let content = line;
					let checked = false;
					if (line.startsWith('# ')) {
						type = 'h1';
						content = line.substring(2);
					} else if (line.startsWith('## ')) {
						type = 'h2';
						content = line.substring(3);
					} else if (line.startsWith('### ')) {
						type = 'h3';
						content = line.substring(4);
					} else if (line.startsWith('#### ')) {
						type = 'h4';
						content = line.substring(5);
					} else if (line.startsWith('- [x] ')) {
						type = 'check';
						checked = true;
						content = line.substring(6);
					} else if (line.startsWith('- [ ] ')) {
						type = 'check';
						checked = false;
						content = line.substring(6);
					} else if (line.startsWith('- ') || line.startsWith('* ')) {
						type = 'bullet';
						content = line.substring(2);
					} else if (/^\d+\.\s/.test(line)) {
						type = 'number';
						content = line.replace(/^\d+\.\s/, '');
					} else if (line.startsWith('> ')) {
						type = 'quote';
						content = line.substring(2);
					} else if (line.startsWith(':::callout')) {
						type = 'callout';
						content = line.replace(/:::callout\s?/, '');
					} else if (line === '---' || line === '***') {
						type = 'divider';
						content = '';
					} else if (line.startsWith('```')) {
						type = 'code';
						content = line.replace(/```/g, '');
					}
					return { id: String(idx + 1), type, content, checked };
				});
			};

			const blocksToMarkdown = (blocks: Block[]): string => {
				return blocks.map(b => {
					if (b.type === 'h1') return `# ${b.content}`;
					if (b.type === 'h2') return `## ${b.content}`;
					if (b.type === 'h3') return `### ${b.content}`;
					if (b.type === 'h4') return `#### ${b.content}`;
					if (b.type === 'bullet') return `- ${b.content}`;
					if (b.type === 'number') return `1. ${b.content}`;
					if (b.type === 'check') return `- [${b.checked ? 'x' : ' '}] ${b.content}`;
					if (b.type === 'quote') return `> ${b.content}`;
					if (b.type === 'callout') return `:::callout\n${b.content}`;
					if (b.type === 'divider') return `---`;
					if (b.type === 'code') return `\`\`\`js\n${b.content}\n\`\`\``;
					return b.content;
				}).join('\n');
			};

			const AffineComponent = () => {
				const mainContainerRef = React.useRef<HTMLDivElement>(null);
				const [blocks, setBlocks] = React.useState<Block[]>(parseMarkdown(rawMarkdown));
				const [showSlashMenu, setShowSlashMenu] = React.useState(false);
				const [slashMenuPos, setSlashMenuPos] = React.useState<{ top: number; left: number }>({ top: 0, left: 0 });
				const [activeBlockIndex, setActiveBlockIndex] = React.useState<number | null>(null);

				const [showToolbar, setShowToolbar] = React.useState(false);
				const [toolbarPos, setToolbarPos] = React.useState<{ top: number; left: number }>({ top: 0, left: 0 });
				const [selectionRange, setSelectionRange] = React.useState<{ start: number; end: number } | null>(null);

				const [theme, setTheme] = React.useState<'light' | 'dark'>(
					isDark(this.themeService.getColorTheme().type) ? 'dark' : 'light'
				);

				React.useEffect(() => {
					const disposable = this.themeService.onDidColorThemeChange(e => {
						setTheme(isDark(e.type) ? 'dark' : 'light');
					});
					return () => disposable.dispose();
				}, []);

				const updateAndSaveBlocks = (newBlocks: Block[]) => {
					setBlocks(newBlocks);
					const mdText = blocksToMarkdown(newBlocks);
					this.fileService.writeFile(input.resource, VSBuffer.fromString(mdText));
				};

				// Detect text selection inside input / textarea
				const checkTextSelection = (target: HTMLInputElement | HTMLTextAreaElement, blockIdx: number) => {
					const start = target.selectionStart ?? 0;
					const end = target.selectionEnd ?? 0;

					if (start !== end && mainContainerRef.current) {
						const rect = target.getBoundingClientRect();
						const containerRect = mainContainerRef.current.getBoundingClientRect();

						const top = Math.max(10, rect.top - containerRect.top - 46);
						const left = Math.max(10, Math.min(containerRect.width - 460, rect.left - containerRect.left));

						setToolbarPos({ top, left });
						setSelectionRange({ start, end });
						setActiveBlockIndex(blockIdx);
						setShowToolbar(true);
					} else {
						setShowToolbar(false);
					}
				};

				// Formatting helpers for selection
				const formatSelection = (prefix: string, suffix = prefix) => {
					if (activeBlockIndex === null || !selectionRange) return;
					const updated = [...blocks];
					const curr = updated[activeBlockIndex].content;
					const { start, end } = selectionRange;

					const before = curr.substring(0, start);
					const selected = curr.substring(start, end);
					const after = curr.substring(end);

					updated[activeBlockIndex].content = `${before}${prefix}${selected}${suffix}${after}`;
					updateAndSaveBlocks(updated);
					setShowToolbar(false);
				};

				const handleBlockChange = (index: number, value: string) => {
					const updated = [...blocks];
					updated[index].content = value;
					setActiveBlockIndex(index);

					if (value.endsWith('/')) {
						const activeEl = document.activeElement as HTMLElement;
						if (activeEl && mainContainerRef.current) {
							const rect = activeEl.getBoundingClientRect();
							const containerRect = mainContainerRef.current.getBoundingClientRect();
							setSlashMenuPos({
								top: rect.bottom - containerRect.top + 4,
								left: Math.min(containerRect.width - 320, rect.left - containerRect.left)
							});
							setShowSlashMenu(true);
						}
					} else if (!value.includes('/')) {
						if (showSlashMenu) {
							setShowSlashMenu(false);
						}
					}
					updateAndSaveBlocks(updated);
				};

				const applyBlockType = (type: Block['type'], customContent?: string) => {
					if (activeBlockIndex !== null) {
						const updated = [...blocks];
						updated[activeBlockIndex].content = (customContent !== undefined ? customContent : updated[activeBlockIndex].content).replace(/\/$/, '');
						updated[activeBlockIndex].type = type;
						updateAndSaveBlocks(updated);
					}
					setShowSlashMenu(false);
				};

				const applyAlign = (align: 'left' | 'center' | 'right') => {
					if (activeBlockIndex !== null) {
						const updated = [...blocks];
						updated[activeBlockIndex].align = align;
						updateAndSaveBlocks(updated);
					}
				};

				const insertDate = (type: 'today' | 'tomorrow' | 'yesterday' | 'now') => {
					const date = new Date();
					if (type === 'tomorrow') date.setDate(date.getDate() + 1);
					if (type === 'yesterday') date.setDate(date.getDate() - 1);

					const formatted = type === 'now'
						? date.toISOString().replace('T', ' ').substring(0, 16)
						: date.toISOString().split('T')[0];

					if (activeBlockIndex !== null) {
						const updated = [...blocks];
						updated[activeBlockIndex].content = updated[activeBlockIndex].content.replace(/\/$/, '') + ` ${formatted}`;
						updateAndSaveBlocks(updated);
					}
					setShowSlashMenu(false);
				};

				const duplicateLine = () => {
					if (activeBlockIndex === null) return;
					const updated = [...blocks];
					const target = { ...updated[activeBlockIndex], id: String(Date.now()) };
					updated.splice(activeBlockIndex + 1, 0, target);
					updateAndSaveBlocks(updated);
					setShowSlashMenu(false);
				};

				const moveLine = (dir: 'up' | 'down') => {
					if (activeBlockIndex === null) return;
					const targetIdx = dir === 'up' ? activeBlockIndex - 1 : activeBlockIndex + 1;
					if (targetIdx < 0 || targetIdx >= blocks.length) return;
					const updated = [...blocks];
					const [removed] = updated.splice(activeBlockIndex, 1);
					updated.splice(targetIdx, 0, removed);
					setActiveBlockIndex(targetIdx);
					updateAndSaveBlocks(updated);
					setShowSlashMenu(false);
				};

				const deleteLine = () => {
					if (activeBlockIndex === null || blocks.length <= 1) return;
					const updated = [...blocks];
					updated.splice(activeBlockIndex, 1);
					setActiveBlockIndex(Math.max(0, activeBlockIndex - 1));
					updateAndSaveBlocks(updated);
					setShowSlashMenu(false);
				};

				const addBlock = (afterIndex: number) => {
					const updated = [...blocks];
					updated.splice(afterIndex + 1, 0, { id: String(Date.now()), type: 'paragraph', content: '' });
					updateAndSaveBlocks(updated);
				};

				const toggleCheck = (index: number) => {
					const updated = [...blocks];
					updated[index].checked = !updated[index].checked;
					updateAndSaveBlocks(updated);
				};

				const isDarkMode = theme === 'dark';

				return (
					<div
						ref={mainContainerRef}
						style={{
							width: '100%',
							height: '100%',
							display: 'flex',
							flexDirection: 'column',
							backgroundColor: isDarkMode ? '#1e1e1e' : '#ffffff',
							color: isDarkMode ? '#d4d4d4' : '#1e1e1e',
							fontFamily: 'Inter, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif',
							overflowY: 'auto',
							position: 'relative'
						}}
					>
						{/* Document Content Area */}
						<div style={{ maxWidth: '820px', width: '100%', margin: '0 auto', padding: '36px 32px' }}>
							{blocks.map((block, idx) => (
								<div key={block.id} style={{ marginBottom: '10px', position: 'relative', textAlign: block.align || 'left' }}>
									{block.type === 'h1' && (
										<input
											value={block.content}
											onFocus={() => setActiveBlockIndex(idx)}
											onSelect={e => checkTextSelection(e.currentTarget, idx)}
											onMouseUp={e => checkTextSelection(e.currentTarget, idx)}
											onKeyUp={e => checkTextSelection(e.currentTarget, idx)}
											onChange={e => handleBlockChange(idx, e.target.value)}
											onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); addBlock(idx); } }}
											placeholder="Heading 1"
											style={{
												width: '100%',
												fontSize: '28px',
												fontWeight: 700,
												border: 'none',
												outline: 'none',
												backgroundColor: 'transparent',
												color: 'inherit',
												lineHeight: '1.3'
											}}
										/>
									)}
									{block.type === 'h2' && (
										<input
											value={block.content}
											onFocus={() => setActiveBlockIndex(idx)}
											onSelect={e => checkTextSelection(e.currentTarget, idx)}
											onMouseUp={e => checkTextSelection(e.currentTarget, idx)}
											onKeyUp={e => checkTextSelection(e.currentTarget, idx)}
											onChange={e => handleBlockChange(idx, e.target.value)}
											onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); addBlock(idx); } }}
											placeholder="Heading 2"
											style={{
												width: '100%',
												fontSize: '22px',
												fontWeight: 600,
												border: 'none',
												outline: 'none',
												backgroundColor: 'transparent',
												color: 'inherit',
												lineHeight: '1.35'
											}}
										/>
									)}
									{block.type === 'h3' && (
										<input
											value={block.content}
											onFocus={() => setActiveBlockIndex(idx)}
											onSelect={e => checkTextSelection(e.currentTarget, idx)}
											onMouseUp={e => checkTextSelection(e.currentTarget, idx)}
											onKeyUp={e => checkTextSelection(e.currentTarget, idx)}
											onChange={e => handleBlockChange(idx, e.target.value)}
											onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); addBlock(idx); } }}
											placeholder="Heading 3"
											style={{
												width: '100%',
												fontSize: '18px',
												fontWeight: 600,
												border: 'none',
												outline: 'none',
												backgroundColor: 'transparent',
												color: 'inherit',
												lineHeight: '1.4'
											}}
										/>
									)}
									{block.type === 'h4' && (
										<input
											value={block.content}
											onFocus={() => setActiveBlockIndex(idx)}
											onSelect={e => checkTextSelection(e.currentTarget, idx)}
											onMouseUp={e => checkTextSelection(e.currentTarget, idx)}
											onKeyUp={e => checkTextSelection(e.currentTarget, idx)}
											onChange={e => handleBlockChange(idx, e.target.value)}
											onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); addBlock(idx); } }}
											placeholder="Heading 4"
											style={{
												width: '100%',
												fontSize: '16px',
												fontWeight: 600,
												border: 'none',
												outline: 'none',
												backgroundColor: 'transparent',
												color: 'inherit',
												lineHeight: '1.4'
											}}
										/>
									)}
									{block.type === 'paragraph' && (
										<input
											value={block.content}
											onFocus={() => setActiveBlockIndex(idx)}
											onSelect={e => checkTextSelection(e.currentTarget, idx)}
											onMouseUp={e => checkTextSelection(e.currentTarget, idx)}
											onKeyUp={e => checkTextSelection(e.currentTarget, idx)}
											onChange={e => handleBlockChange(idx, e.target.value)}
											onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); addBlock(idx); } }}
											placeholder="Start typing or press '/' for commands..."
											style={{
												width: '100%',
												fontSize: '15px',
												border: 'none',
												outline: 'none',
												backgroundColor: 'transparent',
												color: 'inherit',
												lineHeight: '1.6'
											}}
										/>
									)}
									{block.type === 'bullet' && (
										<div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
											<span style={{ fontSize: '18px', lineHeight: 1 }}>•</span>
											<input
												value={block.content}
												onFocus={() => setActiveBlockIndex(idx)}
												onSelect={e => checkTextSelection(e.currentTarget, idx)}
												onMouseUp={e => checkTextSelection(e.currentTarget, idx)}
												onKeyUp={e => checkTextSelection(e.currentTarget, idx)}
												onChange={e => handleBlockChange(idx, e.target.value)}
												onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); addBlock(idx); } }}
												placeholder="List item..."
												style={{
													width: '100%',
													fontSize: '15px',
													border: 'none',
													outline: 'none',
													backgroundColor: 'transparent',
													color: 'inherit'
												}}
											/>
										</div>
									)}
									{block.type === 'number' && (
										<div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
											<span style={{ fontSize: '14px', fontWeight: 600 }}>{idx + 1}.</span>
											<input
												value={block.content}
												onFocus={() => setActiveBlockIndex(idx)}
												onSelect={e => checkTextSelection(e.currentTarget, idx)}
												onMouseUp={e => checkTextSelection(e.currentTarget, idx)}
												onKeyUp={e => checkTextSelection(e.currentTarget, idx)}
												onChange={e => handleBlockChange(idx, e.target.value)}
												onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); addBlock(idx); } }}
												placeholder="Numbered item..."
												style={{
													width: '100%',
													fontSize: '15px',
													border: 'none',
													outline: 'none',
													backgroundColor: 'transparent',
													color: 'inherit'
												}}
											/>
										</div>
									)}
									{block.type === 'check' && (
										<div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
											<input
												type="checkbox"
												checked={!!block.checked}
												onChange={() => toggleCheck(idx)}
												style={{ cursor: 'pointer', width: '16px', height: '16px' }}
											/>
											<input
												value={block.content}
												onFocus={() => setActiveBlockIndex(idx)}
												onSelect={e => checkTextSelection(e.currentTarget, idx)}
												onMouseUp={e => checkTextSelection(e.currentTarget, idx)}
												onKeyUp={e => checkTextSelection(e.currentTarget, idx)}
												onChange={e => handleBlockChange(idx, e.target.value)}
												onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); addBlock(idx); } }}
												placeholder="To-do item..."
												style={{
													width: '100%',
													fontSize: '15px',
													textDecoration: block.checked ? 'line-through' : 'none',
													opacity: block.checked ? 0.6 : 1,
													border: 'none',
													outline: 'none',
													backgroundColor: 'transparent',
													color: 'inherit'
												}}
											/>
										</div>
									)}
									{block.type === 'callout' && (
										<div style={{
											backgroundColor: isDarkMode ? '#1e293b' : '#eff6ff',
											borderLeft: '4px solid #3b82f6',
											borderRadius: '6px',
											padding: '10px 14px',
											display: 'flex',
											alignItems: 'center',
											gap: '10px'
										}}>
											<span style={{ fontSize: '16px' }}>💡</span>
											<input
												value={block.content}
												onFocus={() => setActiveBlockIndex(idx)}
												onSelect={e => checkTextSelection(e.currentTarget, idx)}
												onMouseUp={e => checkTextSelection(e.currentTarget, idx)}
												onKeyUp={e => checkTextSelection(e.currentTarget, idx)}
												onChange={e => handleBlockChange(idx, e.target.value)}
												onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); addBlock(idx); } }}
												placeholder="Callout note..."
												style={{
													width: '100%',
													fontSize: '14px',
													border: 'none',
													outline: 'none',
													backgroundColor: 'transparent',
													color: 'inherit'
												}}
											/>
										</div>
									)}
									{block.type === 'quote' && (
										<div style={{
											borderLeft: '4px solid #3b82f6',
											paddingLeft: '14px',
											margin: '4px 0'
										}}>
											<input
												value={block.content}
												onFocus={() => setActiveBlockIndex(idx)}
												onSelect={e => checkTextSelection(e.currentTarget, idx)}
												onMouseUp={e => checkTextSelection(e.currentTarget, idx)}
												onKeyUp={e => checkTextSelection(e.currentTarget, idx)}
												onChange={e => handleBlockChange(idx, e.target.value)}
												onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); addBlock(idx); } }}
												placeholder="Quote..."
												style={{
													width: '100%',
													fontSize: '15px',
													fontStyle: 'italic',
													border: 'none',
													outline: 'none',
													backgroundColor: 'transparent',
													color: 'inherit'
												}}
											/>
										</div>
									)}
									{block.type === 'divider' && (
										<hr style={{ border: 'none', borderTop: `1px solid ${isDarkMode ? '#333' : '#e5e7eb'}`, margin: '16px 0' }} />
									)}
									{block.type === 'code' && (
										<div style={{
											backgroundColor: isDarkMode ? '#2d2d2d' : '#f3f4f6',
											borderRadius: '8px',
											padding: '12px 16px',
											fontFamily: 'monospace'
										}}>
											<textarea
												value={block.content}
												onFocus={() => setActiveBlockIndex(idx)}
												onSelect={e => checkTextSelection(e.currentTarget, idx)}
												onMouseUp={e => checkTextSelection(e.currentTarget, idx)}
												onKeyUp={e => checkTextSelection(e.currentTarget, idx)}
												onChange={e => handleBlockChange(idx, e.target.value)}
												placeholder="// Code block"
												rows={3}
												style={{
													width: '100%',
													border: 'none',
													outline: 'none',
													backgroundColor: 'transparent',
													color: isDarkMode ? '#9cdcfe' : '#1e293b',
													fontFamily: 'monospace',
													fontSize: '14px',
													resize: 'vertical'
												}}
											/>
										</div>
									)}
								</div>
							))}
						</div>

						{/* Floating Selection Toolbar (AFFiNE Screenshot 2) */}
						{showToolbar && (
							<div
								onMouseDown={e => e.preventDefault()}
								style={{
									position: 'absolute',
									top: `${toolbarPos.top}px`,
									left: `${toolbarPos.left}px`,
									display: 'flex',
									alignItems: 'center',
									gap: '4px',
									backgroundColor: isDarkMode ? '#2b2b2b' : '#ffffff',
									border: `1px solid ${isDarkMode ? '#444' : '#e0e0e0'}`,
									borderRadius: '10px',
									padding: '6px 10px',
									boxShadow: '0 8px 24px rgba(0,0,0,0.3)',
									zIndex: 100
								}}
							>
								<button onClick={() => formatSelection('✨ ')} style={toolbarBtnStyle} title="Ask AI">
									<AiSparkleIcon /> Ask AI
								</button>
								<div style={toolbarDividerStyle(isDarkMode)} />
								<button onClick={() => applyBlockType('h2')} style={toolbarBtnStyle}>T ▾</button>
								<button onClick={() => applyAlign('center')} style={toolbarBtnStyle}>≡ ▾</button>
								<div style={toolbarDividerStyle(isDarkMode)} />
								<button onClick={() => formatSelection('**')} style={toolbarBtnStyle}><b>B</b></button>
								<button onClick={() => formatSelection('`')} style={toolbarBtnStyle}><code>&lt;/&gt;</code></button>
								<button onClick={() => formatSelection('$', '$')} style={toolbarBtnStyle}>TeX</button>
								<button onClick={() => formatSelection('*')} style={toolbarBtnStyle}><i>I</i></button>
								<button onClick={() => formatSelection('[', '](https://)')} style={toolbarBtnStyle} title="Link"><LinkIcon /></button>
								<button onClick={() => formatSelection('~~')} style={toolbarBtnStyle}><s>S</s></button>
								<button onClick={() => formatSelection('<u>', '</u>')} style={toolbarBtnStyle}><u>U</u></button>
								<button onClick={() => formatSelection('<mark>', '</mark>')} style={toolbarBtnStyle} title="Highlight"><PenIcon /></button>
								<button onClick={() => formatSelection('💬 ')} style={toolbarBtnStyle} title="Comment"><CommentIcon /></button>
								<button style={toolbarBtnStyle}>⋮</button>
							</div>
						)}

						{/* AFFiNE Slash Command Popup Menu (With Smooth Scroll) */}
						{showSlashMenu && (
							<div
								onWheel={e => e.stopPropagation()}
								style={{
									position: 'absolute',
									top: `${slashMenuPos.top}px`,
									left: `${slashMenuPos.left}px`,
									width: '300px',
									maxHeight: '320px',
									overflowY: 'auto',
									backgroundColor: isDarkMode ? '#252526' : '#ffffff',
									border: `1px solid ${isDarkMode ? '#3c3c3c' : '#e5e7eb'}`,
									borderRadius: '12px',
									boxShadow: '0 12px 32px rgba(0,0,0,0.35)',
									zIndex: 200,
									padding: '6px'
								}}
							>
								{/* Ask AI Header */}
								<div onClick={() => applyBlockType('paragraph')} style={slashMenuItemStyle(isDarkMode, true)}>
									<AiSparkleIcon />
									<span style={{ color: '#3b82f6', fontWeight: 600 }}>Ask AI</span>
								</div>

								{/* Section: Basic */}
								<div style={slashCategoryHeaderStyle(isDarkMode)}>Basic</div>
								<div onClick={() => applyBlockType('paragraph')} style={slashMenuItemStyle(isDarkMode)}>
									<div style={slashIconStyle(isDarkMode)}>T</div>
									<div><div style={slashTitleStyle}>Text</div><div style={slashDescStyle}>Start typing with plain text.</div></div>
								</div>
								<div onClick={() => applyBlockType('h1')} style={slashMenuItemStyle(isDarkMode)}>
									<div style={slashIconStyle(isDarkMode)}>H1</div>
									<div><div style={slashTitleStyle}>Heading 1</div><div style={slashDescStyle}>Headings in the largest font.</div></div>
								</div>
								<div onClick={() => applyBlockType('h2')} style={slashMenuItemStyle(isDarkMode)}>
									<div style={slashIconStyle(isDarkMode)}>H2</div>
									<div><div style={slashTitleStyle}>Heading 2</div><div style={slashDescStyle}>Headings in the 2nd font size.</div></div>
								</div>
								<div onClick={() => applyBlockType('h3')} style={slashMenuItemStyle(isDarkMode)}>
									<div style={slashIconStyle(isDarkMode)}>H3</div>
									<div><div style={slashTitleStyle}>Heading 3</div><div style={slashDescStyle}>Headings in the 3rd font size.</div></div>
								</div>
								<div onClick={() => applyBlockType('h4')} style={slashMenuItemStyle(isDarkMode)}>
									<div style={slashIconStyle(isDarkMode)}>H</div>
									<div><div style={slashTitleStyle}>Other Headings ›</div><div style={slashDescStyle}>H4, H5, H6 headings.</div></div>
								</div>
								<div onClick={() => applyBlockType('callout')} style={slashMenuItemStyle(isDarkMode)}>
									<div style={slashIconStyle(isDarkMode)}>Aa</div>
									<div><div style={slashTitleStyle}>Callout</div><div style={slashDescStyle}>Let your words stand out.</div></div>
								</div>
								<div onClick={() => applyBlockType('code')} style={slashMenuItemStyle(isDarkMode)}>
									<div style={slashIconStyle(isDarkMode)}>&lt;&gt;</div>
									<div><div style={slashTitleStyle}>Code Block</div><div style={slashDescStyle}>Code snippet with formatting.</div></div>
								</div>
								<div onClick={() => applyBlockType('quote')} style={slashMenuItemStyle(isDarkMode)}>
									<div style={slashIconStyle(isDarkMode)}>&ldquo;&rdquo;</div>
									<div><div style={slashTitleStyle}>Quote</div><div style={slashDescStyle}>Add a blockquote for emphasis.</div></div>
								</div>

								{/* Section: AFFINE AI */}
								<div style={slashCategoryHeaderStyle(isDarkMode)}>AFFINE AI</div>
								<div onClick={() => applyBlockType('paragraph', '✓ Fixed spelling: ')} style={slashMenuItemStyle(isDarkMode)}>
									<div style={slashIconStyle(isDarkMode)}>✓</div>
									<div><div style={slashTitleStyle}>Fix spelling from above</div></div>
								</div>
								<div onClick={() => applyBlockType('paragraph', '✓ Fixed grammar: ')} style={slashMenuItemStyle(isDarkMode)}>
									<div style={slashIconStyle(isDarkMode)}>✓</div>
									<div><div style={slashTitleStyle}>Fix grammar from above</div></div>
								</div>
								<div onClick={() => applyBlockType('paragraph', '✏️ Continued: ')} style={slashMenuItemStyle(isDarkMode)}>
									<div style={slashIconStyle(isDarkMode)}>✏️</div>
									<div><div style={slashTitleStyle}>Continue writing</div></div>
								</div>
								<div onClick={() => applyBlockType('paragraph', '📝 Summary: ')} style={slashMenuItemStyle(isDarkMode)}>
									<div style={slashIconStyle(isDarkMode)}>📝</div>
									<div><div style={slashTitleStyle}>Summarize</div></div>
								</div>

								{/* Section: List */}
								<div style={slashCategoryHeaderStyle(isDarkMode)}>List</div>
								<div onClick={() => applyBlockType('bullet')} style={slashMenuItemStyle(isDarkMode)}>
									<div style={slashIconStyle(isDarkMode)}>•</div>
									<div><div style={slashTitleStyle}>Bulleted List</div><div style={slashDescStyle}>Create a bulleted list.</div></div>
								</div>
								<div onClick={() => applyBlockType('number')} style={slashMenuItemStyle(isDarkMode)}>
									<div style={slashIconStyle(isDarkMode)}>1.</div>
									<div><div style={slashTitleStyle}>Numbered List</div><div style={slashDescStyle}>Create a numbered list.</div></div>
								</div>
								<div onClick={() => applyBlockType('check')} style={slashMenuItemStyle(isDarkMode)}>
									<div style={slashIconStyle(isDarkMode)}>☑</div>
									<div><div style={slashTitleStyle}>To-do List</div><div style={slashDescStyle}>Add tasks to a to-do list.</div></div>
								</div>

								{/* Section: Align */}
								<div style={slashCategoryHeaderStyle(isDarkMode)}>Align</div>
								<div onClick={() => { applyAlign('left'); setShowSlashMenu(false); }} style={slashMenuItemStyle(isDarkMode)}>
									<div style={slashIconStyle(isDarkMode)}>≡</div>
									<div><div style={slashTitleStyle}>Align left</div></div>
								</div>
								<div onClick={() => { applyAlign('center'); setShowSlashMenu(false); }} style={slashMenuItemStyle(isDarkMode)}>
									<div style={slashIconStyle(isDarkMode)}>≡</div>
									<div><div style={slashTitleStyle}>Align center</div></div>
								</div>
								<div onClick={() => { applyAlign('right'); setShowSlashMenu(false); }} style={slashMenuItemStyle(isDarkMode)}>
									<div style={slashIconStyle(isDarkMode)}>≡</div>
									<div><div style={slashTitleStyle}>Align right</div></div>
								</div>

								{/* Section: Style */}
								<div style={slashCategoryHeaderStyle(isDarkMode)}>Style</div>
								<div onClick={() => { formatSelection('**'); setShowSlashMenu(false); }} style={slashMenuItemStyle(isDarkMode)}>
									<div style={slashIconStyle(isDarkMode)}>B</div>
									<div><div style={slashTitleStyle}>Bold</div></div>
								</div>
								<div onClick={() => { formatSelection('*'); setShowSlashMenu(false); }} style={slashMenuItemStyle(isDarkMode)}>
									<div style={slashIconStyle(isDarkMode)}>I</div>
									<div><div style={slashTitleStyle}>Italic</div></div>
								</div>
								<div onClick={() => { formatSelection('<u>', '</u>'); setShowSlashMenu(false); }} style={slashMenuItemStyle(isDarkMode)}>
									<div style={slashIconStyle(isDarkMode)}>U</div>
									<div><div style={slashTitleStyle}>Underline</div></div>
								</div>
								<div onClick={() => { formatSelection('~~'); setShowSlashMenu(false); }} style={slashMenuItemStyle(isDarkMode)}>
									<div style={slashIconStyle(isDarkMode)}>S</div>
									<div><div style={slashTitleStyle}>Strikethrough</div></div>
								</div>

								{/* Section: Date */}
								<div style={slashCategoryHeaderStyle(isDarkMode)}>Date</div>
								<div onClick={() => insertDate('today')} style={slashMenuItemStyle(isDarkMode)}>
									<div style={slashIconStyle(isDarkMode)}>📅</div>
									<div><div style={slashTitleStyle}>Today</div><div style={slashDescStyle}>Insert today's date.</div></div>
								</div>
								<div onClick={() => insertDate('tomorrow')} style={slashMenuItemStyle(isDarkMode)}>
									<div style={slashIconStyle(isDarkMode)}>📅</div>
									<div><div style={slashTitleStyle}>Tomorrow</div><div style={slashDescStyle}>Insert tomorrow's date.</div></div>
								</div>
								<div onClick={() => insertDate('yesterday')} style={slashMenuItemStyle(isDarkMode)}>
									<div style={slashIconStyle(isDarkMode)}>📅</div>
									<div><div style={slashTitleStyle}>Yesterday</div><div style={slashDescStyle}>Insert yesterday's date.</div></div>
								</div>
								<div onClick={() => insertDate('now')} style={slashMenuItemStyle(isDarkMode)}>
									<div style={slashIconStyle(isDarkMode)}>⏰</div>
									<div><div style={slashTitleStyle}>Now</div><div style={slashDescStyle}>Insert current timestamp.</div></div>
								</div>

								{/* Section: Content & Media */}
								<div style={slashCategoryHeaderStyle(isDarkMode)}>Content & Media</div>
								<div onClick={() => applyBlockType('paragraph', '[Link](https://)')} style={slashMenuItemStyle(isDarkMode)}>
									<div style={slashIconStyle(isDarkMode)}>🔗</div>
									<div><div style={slashTitleStyle}>Link</div><div style={slashDescStyle}>Add a bookmark for reference.</div></div>
								</div>
								<div onClick={() => applyBlockType('code')} style={slashMenuItemStyle(isDarkMode)}>
									<div style={slashIconStyle(isDarkMode)}>TeX</div>
									<div><div style={slashTitleStyle}>Equation</div><div style={slashDescStyle}>Create a equation block.</div></div>
								</div>
								<div onClick={() => applyBlockType('divider')} style={slashMenuItemStyle(isDarkMode)}>
									<div style={slashIconStyle(isDarkMode)}>📊</div>
									<div><div style={slashTitleStyle}>Table</div><div style={slashDescStyle}>Create a simple table.</div></div>
								</div>

								{/* Section: Actions */}
								<div style={slashCategoryHeaderStyle(isDarkMode)}>Actions</div>
								<div onClick={() => moveLine('up')} style={slashMenuItemStyle(isDarkMode)}>
									<div style={slashIconStyle(isDarkMode)}>↑</div>
									<div><div style={slashTitleStyle}>Move Up</div><div style={slashDescStyle}>Shift this line up.</div></div>
								</div>
								<div onClick={() => moveLine('down')} style={slashMenuItemStyle(isDarkMode)}>
									<div style={slashIconStyle(isDarkMode)}>↓</div>
									<div><div style={slashTitleStyle}>Move Down</div><div style={slashDescStyle}>Shift this line down.</div></div>
								</div>
								<div onClick={duplicateLine} style={slashMenuItemStyle(isDarkMode)}>
									<div style={slashIconStyle(isDarkMode)}>↗</div>
									<div><div style={slashTitleStyle}>Duplicate</div><div style={slashDescStyle}>Create a duplicate of this line.</div></div>
								</div>
								<div onClick={deleteLine} style={slashMenuItemStyle(isDarkMode)}>
									<div style={slashIconStyle(isDarkMode)}>🗑️</div>
									<div><div style={slashTitleStyle}>Delete</div><div style={slashDescStyle}>Remove this line permanently.</div></div>
								</div>
							</div>
						)}
					</div>
				);
			};

			this.reactRoot?.render(<AffineComponent />);
		}
	}

	override clearInput(): void {
		super.clearInput();
		this.reactRoot?.render(<div />);
	}

	override layout(dimension: { width: number; height: number }): void {
		if (this.container) {
			this.container.style.width = `${dimension.width}px`;
			this.container.style.height = `${dimension.height}px`;
		}
	}
}

// Crisp Inline SVG Icons
const AiSparkleIcon = () => (
	<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="#3b82f6" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
		<path d="M12 2l2.4 6.6L21 11l-6.6 2.4L12 20l-2.4-6.6L3 11l6.6-2.4z"/>
	</svg>
);

const LinkIcon = () => (
	<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
		<path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"/>
		<path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"/>
	</svg>
);

const PenIcon = () => (
	<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
		<path d="M12 20h9"/>
		<path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z"/>
	</svg>
);

const CommentIcon = () => (
	<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
		<path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/>
	</svg>
);

const toolbarBtnStyle: React.CSSProperties = {
	background: 'none',
	border: 'none',
	color: 'inherit',
	padding: '5px 8px',
	borderRadius: '6px',
	cursor: 'pointer',
	fontSize: '13px',
	display: 'inline-flex',
	alignItems: 'center',
	gap: '4px'
};

const toolbarDividerStyle = (isDark: boolean): React.CSSProperties => ({
	width: '1px',
	height: '18px',
	backgroundColor: isDark ? '#444' : '#e0e0e0',
	margin: '0 4px'
});

const slashCategoryHeaderStyle = (isDark: boolean): React.CSSProperties => ({
	fontSize: '11px',
	fontWeight: 600,
	color: isDark ? '#888' : '#9ca3af',
	padding: '8px 10px 4px'
});

const slashMenuItemStyle = (isDark: boolean, isAi = false): React.CSSProperties => ({
	display: 'flex',
	alignItems: 'center',
	gap: '12px',
	padding: '8px 10px',
	borderRadius: '8px',
	cursor: 'pointer',
	backgroundColor: isAi ? (isDark ? '#1e293b' : '#eff6ff') : 'transparent',
	transition: 'background 0.15s ease'
});

const slashIconStyle = (isDark: boolean): React.CSSProperties => ({
	width: '28px',
	height: '28px',
	borderRadius: '6px',
	border: `1px solid ${isDark ? '#444' : '#e5e7eb'}`,
	display: 'flex',
	alignItems: 'center',
	justifyContent: 'center',
	fontWeight: 700,
	fontSize: '12px'
});

const slashTitleStyle: React.CSSProperties = {
	fontWeight: 600,
	fontSize: '13px'
};

const slashDescStyle: React.CSSProperties = {
	fontSize: '11px',
	opacity: 0.6
};
