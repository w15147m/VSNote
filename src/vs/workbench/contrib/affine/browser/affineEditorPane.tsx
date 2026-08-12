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
	type: 'paragraph' | 'h1' | 'h2' | 'h3' | 'code' | 'quote';
	content: string;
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

			// Parse markdown lines into initial blocks
			const parseMarkdown = (text: string): Block[] => {
				const lines = text.split('\n');
				if (lines.length === 0 || (lines.length === 1 && !lines[0])) {
					return [{ id: '1', type: 'paragraph', content: '' }];
				}
				return lines.map((line, idx) => {
					let type: Block['type'] = 'paragraph';
					let content = line;
					if (line.startsWith('# ')) {
						type = 'h1';
						content = line.substring(2);
					} else if (line.startsWith('## ')) {
						type = 'h2';
						content = line.substring(3);
					} else if (line.startsWith('### ')) {
						type = 'h3';
						content = line.substring(4);
					} else if (line.startsWith('> ')) {
						type = 'quote';
						content = line.substring(2);
					} else if (line.startsWith('```')) {
						type = 'code';
						content = line.replace(/```/g, '');
					}
					return { id: String(idx + 1), type, content };
				});
			};

			const blocksToMarkdown = (blocks: Block[]): string => {
				return blocks.map(b => {
					if (b.type === 'h1') return `# ${b.content}`;
					if (b.type === 'h2') return `## ${b.content}`;
					if (b.type === 'h3') return `### ${b.content}`;
					if (b.type === 'quote') return `> ${b.content}`;
					if (b.type === 'code') return `\`\`\`js\n${b.content}\n\`\`\``;
					return b.content;
				}).join('\n');
			};

			const AffineComponent = () => {
				const [blocks, setBlocks] = React.useState<Block[]>(parseMarkdown(rawMarkdown));
				const [showSlashMenu, setShowSlashMenu] = React.useState(false);
				const [slashMenuPos, setSlashMenuPos] = React.useState<{ top: number; left: number }>({ top: 0, left: 0 });
				const [activeBlockIndex, setActiveBlockIndex] = React.useState<number | null>(null);

				// Floating Selection Toolbar state
				const [showToolbar, setShowToolbar] = React.useState(false);
				const [toolbarPos, setToolbarPos] = React.useState<{ top: number; left: number }>({ top: 0, left: 0 });

				const [theme, setTheme] = React.useState<'light' | 'dark'>(
					isDark(this.themeService.getColorTheme().type) ? 'dark' : 'light'
				);

				React.useEffect(() => {
					const disposable = this.themeService.onDidColorThemeChange(e => {
						setTheme(isDark(e.type) ? 'dark' : 'light');
					});
					return () => disposable.dispose();
				}, []);

				// Save blocks back to file
				const updateAndSaveBlocks = (newBlocks: Block[]) => {
					setBlocks(newBlocks);
					const mdText = blocksToMarkdown(newBlocks);
					this.fileService.writeFile(input.resource, VSBuffer.fromString(mdText));
				};

				// Handle text selection for floating toolbar
				const handleMouseUp = () => {
					const selection = window.getSelection();
					if (selection && selection.toString().trim().length > 0) {
						const range = selection.getRangeAt(0);
						const rect = range.getBoundingClientRect();
						setToolbarPos({
							top: rect.top - 52,
							left: rect.left + rect.width / 2 - 180
						});
						setShowToolbar(true);
					} else {
						setShowToolbar(false);
					}
				};

				const handleBlockChange = (index: number, value: string) => {
					const updated = [...blocks];
					updated[index].content = value;

					// Check for slash menu trigger
					if (value.endsWith('/')) {
						const activeEl = document.activeElement as HTMLElement;
						if (activeEl) {
							const rect = activeEl.getBoundingClientRect();
							setSlashMenuPos({ top: rect.bottom + 4, left: rect.left });
							setShowSlashMenu(true);
							setActiveBlockIndex(index);
						}
					} else if (!value.includes('/')) {
						if (showSlashMenu && activeBlockIndex === index) {
							setShowSlashMenu(false);
						}
					}
					updateAndSaveBlocks(updated);
				};

				const applyBlockType = (type: Block['type']) => {
					if (activeBlockIndex !== null) {
						const updated = [...blocks];
						// Remove trailing slash
						updated[activeBlockIndex].content = updated[activeBlockIndex].content.replace(/\/$/, '');
						updated[activeBlockIndex].type = type;
						updateAndSaveBlocks(updated);
					}
					setShowSlashMenu(false);
				};

				const addBlock = (afterIndex: number) => {
					const updated = [...blocks];
					updated.splice(afterIndex + 1, 0, { id: String(Date.now()), type: 'paragraph', content: '' });
					updateAndSaveBlocks(updated);
				};

				const isDarkMode = theme === 'dark';

				return (
					<div
						onMouseUp={handleMouseUp}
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
						{/* AFFiNE Header Bar */}
						<div style={{
							display: 'flex',
							alignItems: 'center',
							justifyContent: 'space-between',
							padding: '10px 24px',
							borderBottom: `1px solid ${isDarkMode ? '#333' : '#e5e7eb'}`,
							backgroundColor: isDarkMode ? '#252526' : '#f9fafb',
							position: 'sticky',
							top: 0,
							zIndex: 10
						}}>
							<div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
								<span style={{
									padding: '3px 10px',
									borderRadius: '6px',
									backgroundColor: '#2563eb',
									color: '#ffffff',
									fontSize: '11px',
									fontWeight: 700,
									letterSpacing: '0.6px',
									textTransform: 'uppercase'
								}}>AFFiNE</span>
								<span style={{ fontSize: '13px', fontWeight: 600, color: isDarkMode ? '#cccccc' : '#374151' }}>
									{input.getName()}
								</span>
							</div>
							<div style={{ fontSize: '12px', opacity: 0.6 }}>
								Press <code style={{ padding: '2px 6px', background: isDarkMode ? '#333' : '#e5e7eb', borderRadius: '4px' }}>/</code> for commands
							</div>
						</div>

						{/* Document Content Area */}
						<div style={{ maxWidth: '820px', width: '100%', margin: '0 auto', padding: '40px 32px' }}>
							{blocks.map((block, idx) => (
								<div key={block.id} style={{ marginBottom: '12px', position: 'relative' }}>
									{block.type === 'h1' && (
										<input
											value={block.content}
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
									{block.type === 'paragraph' && (
										<input
											value={block.content}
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
									{block.type === 'quote' && (
										<div style={{
											borderLeft: '4px solid #3b82f6',
											paddingLeft: '14px',
											margin: '4px 0'
										}}>
											<input
												value={block.content}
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
									{block.type === 'code' && (
										<div style={{
											backgroundColor: isDarkMode ? '#2d2d2d' : '#f3f4f6',
											borderRadius: '8px',
											padding: '12px 16px',
											fontFamily: 'monospace'
										}}>
											<textarea
												value={block.content}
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
								style={{
									position: 'fixed',
									top: `${Math.max(10, toolbarPos.top)}px`,
									left: `${Math.max(10, toolbarPos.left)}px`,
									display: 'flex',
									alignItems: 'center',
									gap: '4px',
									backgroundColor: isDarkMode ? '#2b2b2b' : '#ffffff',
									border: `1px solid ${isDarkMode ? '#444' : '#e0e0e0'}`,
									borderRadius: '10px',
									padding: '6px 10px',
									boxShadow: '0 8px 24px rgba(0,0,0,0.25)',
									zIndex: 100,
									backdropFilter: 'blur(8px)'
								}}
							>
								<button style={toolbarBtnStyle}>✨ Ask AI</button>
								<div style={toolbarDividerStyle(isDarkMode)} />
								<button style={toolbarBtnStyle}>T ▾</button>
								<button style={toolbarBtnStyle}>≡ ▾</button>
								<div style={toolbarDividerStyle(isDarkMode)} />
								<button style={toolbarBtnStyle}><b>B</b></button>
								<button style={toolbarBtnStyle}><code>&lt;/&gt;</code></button>
								<button style={toolbarBtnStyle}>TeX</button>
								<button style={toolbarBtnStyle}><i>I</i></button>
								<button style={toolbarBtnStyle}>🔗</button>
								<button style={toolbarBtnStyle}><s>S</s></button>
								<button style={toolbarBtnStyle}><u>U</u></button>
								<button style={toolbarBtnStyle}>🖌️ ▾</button>
								<button style={toolbarBtnStyle}>💬</button>
								<button style={toolbarBtnStyle}>⋮</button>
							</div>
						)}

						{/* AFFiNE Slash Command Popup Menu (AFFiNE Screenshot 1) */}
						{showSlashMenu && (
							<div
								style={{
									position: 'fixed',
									top: `${slashMenuPos.top}px`,
									left: `${slashMenuPos.left}px`,
									width: '280px',
									backgroundColor: isDarkMode ? '#252526' : '#ffffff',
									border: `1px solid ${isDarkMode ? '#3c3c3c' : '#e5e7eb'}`,
									borderRadius: '12px',
									boxShadow: '0 12px 32px rgba(0,0,0,0.3)',
									zIndex: 200,
									overflow: 'hidden',
									padding: '6px'
								}}
							>
								{/* Ask AI Command */}
								<div
									onClick={() => applyBlockType('paragraph')}
									style={slashMenuItemStyle(isDarkMode, true)}
								>
									<span style={{ fontSize: '16px' }}>✨</span>
									<span style={{ color: '#3b82f6', fontWeight: 600 }}>Ask AI</span>
								</div>

								<div style={{ fontSize: '11px', fontWeight: 600, color: isDarkMode ? '#888' : '#9ca3af', padding: '8px 10px 4px' }}>
									Basic
								</div>

								<div onClick={() => applyBlockType('paragraph')} style={slashMenuItemStyle(isDarkMode)}>
									<div style={slashIconStyle(isDarkMode)}>T</div>
									<div>
										<div style={{ fontWeight: 600, fontSize: '13px' }}>Text</div>
										<div style={slashDescStyle}>Start typing with plain text.</div>
									</div>
								</div>

								<div onClick={() => applyBlockType('h1')} style={slashMenuItemStyle(isDarkMode)}>
									<div style={slashIconStyle(isDarkMode)}>H1</div>
									<div>
										<div style={{ fontWeight: 600, fontSize: '13px' }}>Heading 1</div>
										<div style={slashDescStyle}>Headings in the largest font.</div>
									</div>
								</div>

								<div onClick={() => applyBlockType('h2')} style={slashMenuItemStyle(isDarkMode)}>
									<div style={slashIconStyle(isDarkMode)}>H2</div>
									<div>
										<div style={{ fontWeight: 600, fontSize: '13px' }}>Heading 2</div>
										<div style={slashDescStyle}>Headings in the 2nd font size.</div>
									</div>
								</div>

								<div onClick={() => applyBlockType('h3')} style={slashMenuItemStyle(isDarkMode)}>
									<div style={slashIconStyle(isDarkMode)}>H3</div>
									<div>
										<div style={{ fontWeight: 600, fontSize: '13px' }}>Heading 3</div>
										<div style={slashDescStyle}>Headings in the 3rd font size.</div>
									</div>
								</div>

								<div onClick={() => applyBlockType('code')} style={slashMenuItemStyle(isDarkMode)}>
									<div style={slashIconStyle(isDarkMode)}>&lt;&gt;</div>
									<div>
										<div style={{ fontWeight: 600, fontSize: '13px' }}>Code Block</div>
										<div style={slashDescStyle}>Code snippet with formatting.</div>
									</div>
								</div>

								<div onClick={() => applyBlockType('quote')} style={slashMenuItemStyle(isDarkMode)}>
									<div style={slashIconStyle(isDarkMode)}>&ldquo;&rdquo;</div>
									<div>
										<div style={{ fontWeight: 600, fontSize: '13px' }}>Quote</div>
										<div style={slashDescStyle}>Add a blockquote for emphasis.</div>
									</div>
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

// Helpers for toolbar & menu styling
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

const slashDescStyle: React.CSSProperties = {
	fontSize: '11px',
	opacity: 0.6
};
