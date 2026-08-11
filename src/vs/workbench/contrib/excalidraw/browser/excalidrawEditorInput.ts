import { URI } from 'vs/base/common/uri';
import { EditorInput } from 'vs/workbench/common/editor/editorInput';
import { IFileService } from 'vs/platform/files/common/files';
import { ITextFileService } from 'vs/workbench/services/textfile/common/textfiles';
import { IEditorInput } from 'vs/workbench/common/editor';

export class ExcalidrawEditorInput extends EditorInput {
	static readonly ID: string = 'workbench.editors.excalidrawEditorInput';

	constructor(
		public readonly resource: URI,
		@IFileService private readonly fileService: IFileService,
		@ITextFileService private readonly textFileService: ITextFileService
	) {
		super();
	}

	override get typeId(): string {
		return ExcalidrawEditorInput.ID;
	}

	override get editorId(): string {
		return ExcalidrawEditorInput.ID;
	}

	override getName(): string {
		return this.resource.path.split('/').pop() || 'Untitled.excalidraw';
	}

	override async resolve(): Promise<any> {
		return null; // Return null model, we handle data manually in the pane
	}

	override matches(otherInput: IEditorInput | unknown): boolean {
		if (otherInput instanceof ExcalidrawEditorInput) {
			return this.resource.toString() === otherInput.resource.toString();
		}
		return false;
	}
}
