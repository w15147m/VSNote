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
import { Excalidraw } from '@excalidraw/excalidraw';
import { ExcalidrawEditorInput } from './excalidrawEditorInput';
import { VSBuffer } from 'vs/base/common/buffer';

export class ExcalidrawEditorPane extends EditorPane {
	static readonly ID: string = 'workbench.editors.excalidrawEditor';
	private reactRoot?: Root;
	private container?: HTMLElement;

	constructor(
		group: IEditorGroup,
		@ITelemetryService telemetryService: ITelemetryService,
		@IThemeService themeService: IThemeService,
		@IStorageService storageService: IStorageService,
		@IFileService private readonly fileService: IFileService
	) {
		super(ExcalidrawEditorPane.ID, group, telemetryService, themeService, storageService);
	}

	protected override createEditor(parent: HTMLElement): void {
		this.container = document.createElement('div');
		this.container.style.width = '100%';
		this.container.style.height = '100%';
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

		if (input instanceof ExcalidrawEditorInput) {
			let initialData = null;
			try {
				const fileContent = await this.fileService.readFile(input.resource);
				const text = fileContent.value.toString();
				if (text) {
					initialData = JSON.parse(text);
				}
			} catch (e) {
				console.error("Failed to parse Excalidraw file", e);
			}

			const onChange = (elements: readonly any[], appState: any, files: any) => {
				const data = JSON.stringify({ elements, appState: { ...appState, collaborators: undefined }, files });
				// Auto-save back to the file since we bypassed the standard text model
				this.fileService.writeFile(input.resource, VSBuffer.fromString(data));
			};

			const ExcalidrawWrapper = () => {
				const [theme, setTheme] = React.useState<'light' | 'dark'>(
					isDark(this.themeService.getColorTheme().type) ? 'dark' : 'light'
				);

				React.useEffect(() => {
					const disposable = this.themeService.onDidColorThemeChange(e => {
						setTheme(isDark(e.type) ? 'dark' : 'light');
					});
					return () => disposable.dispose();
				}, []);

				return (
					<div style={{ width: '100%', height: '100%' }}>
						<Excalidraw initialData={initialData} onChange={onChange} theme={theme} name={input.getName()} UIOptions={{ canvasActions: { changeViewBackgroundColor: true, saveToActiveFile: false, loadScene: false, export: false, toggleTheme: false } }} />
					</div>
				);
			};

			this.reactRoot?.render(<ExcalidrawWrapper />);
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
