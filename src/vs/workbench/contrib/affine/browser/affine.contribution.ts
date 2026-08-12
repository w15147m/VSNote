import { Registry } from 'vs/platform/registry/common/platform';
import { IEditorPaneRegistry, EditorPaneDescriptor } from 'vs/workbench/browser/editor';
import { EditorExtensions } from 'vs/workbench/common/editor';
import { SyncDescriptor } from 'vs/platform/instantiation/common/descriptors';
import { AffineEditorPane } from './affineEditorPane';
import { AffineEditorInput } from './affineEditorInput';
import { IWorkbenchContribution, WorkbenchPhase, registerWorkbenchContribution2 } from 'vs/workbench/common/contributions';
import { IEditorResolverService, RegisteredEditorPriority } from 'vs/workbench/services/editor/common/editorResolverService';
import { IInstantiationService } from 'vs/platform/instantiation/common/instantiation';
import { extname } from 'vs/base/common/resources';

Registry.as<IEditorPaneRegistry>(EditorExtensions.EditorPane).registerEditorPane(
	EditorPaneDescriptor.create(AffineEditorPane, AffineEditorPane.ID, 'AFFiNE Editor'),
	[new SyncDescriptor(AffineEditorInput)]
);

class AffineEditorContribution implements IWorkbenchContribution {
	static readonly ID = 'workbench.contrib.affineEditor';

	constructor(
		@IEditorResolverService editorResolverService: IEditorResolverService,
		@IInstantiationService instantiationService: IInstantiationService
	) {
		const options = {
			id: AffineEditorInput.ID,
			label: 'AFFiNE Note Editor',
			detail: 'AFFiNE Block-Based Rich Note Editor',
			priority: RegisteredEditorPriority.exclusive
		};

		const info = {
			singlePerResource: true,
			canSupportResource: (resource: any) => {
				const ext = extname(resource).toLowerCase();
				return ext === '.md' || ext === '.affine';
			}
		};

		const factory = {
			createEditorInput: ({ resource }: any) => {
				return {
					editor: instantiationService.createInstance(AffineEditorInput, resource)
				};
			}
		};

		editorResolverService.registerEditor('*.md', options, info, factory);
		editorResolverService.registerEditor('*.affine', options, info, factory);
	}
}

registerWorkbenchContribution2(AffineEditorContribution.ID, AffineEditorContribution, WorkbenchPhase.BlockStartup);
