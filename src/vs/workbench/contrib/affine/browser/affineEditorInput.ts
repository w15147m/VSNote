import { EditorInput } from 'vs/workbench/common/editor/editorInput';
import { URI } from 'vs/base/common/uri';

export class AffineEditorInput extends EditorInput {
	static readonly ID: string = 'workbench.editors.affineEditorInput';

	constructor(readonly resource: URI) {
		super();
	}

	override get typeId(): string {
		return AffineEditorInput.ID;
	}

	override get editorId(): string {
		return AffineEditorInput.ID;
	}

	override getName(): string {
		return this.resource.path.split('/').pop() || 'Untitled.md';
	}

	override matches(otherInput: EditorInput): boolean {
		if (otherInput instanceof AffineEditorInput) {
			return this.resource.toString() === otherInput.resource.toString();
		}
		return false;
	}
}
