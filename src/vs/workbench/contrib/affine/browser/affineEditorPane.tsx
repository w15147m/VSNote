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
			let initialText = '';
			try {
				const fileContent = await this.fileService.readFile(input.resource);
				initialText = fileContent.value.toString();
			} catch (e) {
				console.error('[AFFiNE] Failed to read markdown file', e);
			}

			const AffineWrapper = () => {
				const [content, setContent] = React.useState(initialText);
				const [theme, setTheme] = React.useState<'light' | 'dark'>(
					isDark(this.themeService.getColorTheme().type) ? 'dark' : 'light'
				);

				React.useEffect(() => {
					const disposable = this.themeService.onDidColorThemeChange(e => {
						setTheme(isDark(e.type) ? 'dark' : 'light');
					});
					return () => disposable.dispose();
				}, []);

				const handleTextChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
					const newText = e.target.value;
					setContent(newText);
					this.fileService.writeFile(input.resource, VSBuffer.fromString(newText));
				};

				const isDarkMode = theme === 'dark';

				return (
					<div style={{
						width: '100%',
						height: '100%',
						display: 'flex',
						flexDirection: 'column',
						backgroundColor: isDarkMode ? '#1e1e1e' : '#ffffff',
						color: isDarkMode ? '#d4d4d4' : '#1e1e1e',
						fontFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif'
					}}>
						{/* AFFiNE Note Header */}
						<div style={{
							display: 'flex',
							alignItems: 'center',
							justify: 'space-between',
							padding: '12px 20px',
							borderBottom: `1px solid ${isDarkMode ? '#333' : '#e0e0e0'}`,
							backgroundColor: isDarkMode ? '#252526' : '#f8f9fa'
						}}>
							<div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontWeight: 600 }}>
								<span style={{
									padding: '2px 8px',
									borderRadius: '4px',
									backgroundColor: '#3b82f6',
									color: '#ffffff',
									fontSize: '11px',
									letterSpacing: '0.5px',
									textTransform: 'uppercase'
								}}>AFFiNE Note</span>
								<span style={{ fontSize: '14px' }}>{input.getName()}</span>
							</div>
						</div>

						{/* Editor Container */}
						<div style={{ flex: 1, padding: '24px', display: 'flex', flexDirection: 'column' }}>
							<textarea
								value={content}
								onChange={handleTextChange}
								placeholder="Start writing your AFFiNE note in Markdown..."
								style={{
									width: '100%',
									height: '100%',
									border: 'none',
									outline: 'none',
									resize: 'none',
									fontSize: '15px',
									lineHeight: '1.6',
									fontFamily: 'inherit',
									backgroundColor: 'transparent',
									color: 'inherit'
								}}
							/>
						</div>
					</div>
				);
			};

			this.reactRoot?.render(<AffineWrapper />);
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
