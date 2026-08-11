import { Registry } from 'vs/platform/registry/common/platform';
import { IEditorPaneRegistry, EditorPaneDescriptor } from 'vs/workbench/browser/editor';
import { EditorExtensions } from 'vs/workbench/common/editor';
import { SyncDescriptor } from 'vs/platform/instantiation/common/descriptors';
import { ExcalidrawEditorPane } from './excalidrawEditorPane';
import { ExcalidrawEditorInput } from './excalidrawEditorInput';
import { IWorkbenchContribution, WorkbenchPhase, registerWorkbenchContribution2 } from 'vs/workbench/common/contributions';
import { IEditorResolverService, RegisteredEditorPriority } from 'vs/workbench/services/editor/common/editorResolverService';
import { IInstantiationService } from 'vs/platform/instantiation/common/instantiation';
import { extname } from 'vs/base/common/resources';

Registry.as<IEditorPaneRegistry>(EditorExtensions.EditorPane).registerEditorPane(
	EditorPaneDescriptor.create(ExcalidrawEditorPane, ExcalidrawEditorPane.ID, 'Excalidraw Editor'),
	[new SyncDescriptor(ExcalidrawEditorInput)]
);

class ExcalidrawEditorContribution implements IWorkbenchContribution {
	static readonly ID = 'workbench.contrib.excalidrawEditor';

	constructor(
		@IEditorResolverService editorResolverService: IEditorResolverService,
		@IInstantiationService instantiationService: IInstantiationService
	) {
		editorResolverService.registerEditor(
			'*.excalidraw',
			{
				id: ExcalidrawEditorInput.ID,
				label: 'Excalidraw Editor',
				detail: 'Native Excalidraw Whiteboard',
				priority: RegisteredEditorPriority.exclusive
			},
			{
				singlePerResource: true,
				canSupportResource: resource => extname(resource) === '.excalidraw'
			},
			{
				createEditorInput: ({ resource }) => {
					return {
						editor: instantiationService.createInstance(ExcalidrawEditorInput, resource)
					};
				}
			}
		);
	}
}

registerWorkbenchContribution2(ExcalidrawEditorContribution.ID, ExcalidrawEditorContribution, WorkbenchPhase.BlockStartup);
