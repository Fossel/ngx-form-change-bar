import { Rule, SchematicContext, SchematicsException, Tree } from '@angular-devkit/schematics';
import { addRootProvider, readWorkspace } from '@schematics/angular/utility';

export interface NgAddOptions {
  project?: string;
  warnOnLeave?: boolean;
  shortcuts?: boolean;
}

/**
 * `ng add ngx-form-change-bar`: the CLI installs the package, this adds
 * `provideFormChangeBar({...})` to the application config.
 */
export function ngAdd(options: NgAddOptions): Rule {
  return async (tree: Tree, context: SchematicContext) => {
    const workspace = await readWorkspace(tree);
    const project =
      options.project ??
      [...workspace.projects.entries()].find(
        ([, p]) => p.extensions['projectType'] === 'application',
      )?.[0];
    if (!project || !workspace.projects.has(project)) {
      throw new SchematicsException(
        'No application found. Run "ng add ngx-form-change-bar --project <name>".',
      );
    }

    const config: string[] = [];
    if (options.warnOnLeave ?? true) {
      config.push('warnOnLeave: true');
    }
    if (options.shortcuts) {
      config.push('saveShortcut: true', 'historyShortcuts: true');
    }
    const args = config.length ? `{ ${config.join(', ')} }` : '';

    context.logger.info(`Adding provideFormChangeBar() to "${project}".`);
    context.logger.info(
      'Next: import FormChangeBar (and FieldChange, ChangedField) in your form component. ' +
        'See https://github.com/Fossel/ngx-form-change-bar#usage',
    );
    return addRootProvider(
      project,
      ({ code, external }) =>
        code`${external('provideFormChangeBar', 'ngx-form-change-bar')}(${args})`,
    );
  };
}
