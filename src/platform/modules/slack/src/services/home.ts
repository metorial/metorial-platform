import { Service } from '@lowerdeck/service';
import { slackGlobalRepository } from '@metorial/multi-region';
import { getTeamClient } from '../internal/installations';
import { getConnectUrl } from '../internal/notices';
import { appHomeView } from '../lib/blocks';
import { getSlackFeatures } from '../lib/features';

class SlackHomeServiceImpl {
  async publish(d: { slackTeamId: string; slackUserId: string }) {
    let team = await getTeamClient({ slackTeamId: d.slackTeamId });
    if (!team) return;

    let selection = await slackGlobalRepository.resolveSelectedLink(d);
    let links =
      selection.type == 'ambiguous'
        ? selection.links
        : selection.type == 'selected'
          ? await slackGlobalRepository.listUserLinks(d)
          : [];
    let selectedId = selection.type == 'selected' ? selection.link.id : null;

    let homes = getSlackFeatures().flatMap(feature => (feature.home ? [feature.home] : []));

    let view = appHomeView({
      intros: homes.flatMap(home => (home.intro ? [home.intro] : [])),
      links: links.map(link => ({
        id: link.id,
        cell: link.owner.identifier,
        label: link.label,
        selected: link.id == selectedId,
        notes: homes.flatMap(home => {
          let note = home.linkNote?.(link);
          return note ? [note] : [];
        }),
        actions: homes.flatMap(home => home.linkActions?.(link) ?? [])
      })),
      connectUrl: await getConnectUrl({ teamId: d.slackTeamId, userId: d.slackUserId }),
      availability:
        selection.type == 'ambiguous'
          ? 'Choose which account I should act as when you message me.'
          : null,
      footerActions: homes.flatMap(
        home => home.footerActions?.({ hasLinks: links.length > 0 }) ?? []
      )
    });

    await team.client.views.publish({ user_id: d.slackUserId, view: view as any });
  }
}

export let slackHomeService = Service.create(
  'slackHomeService',
  () => new SlackHomeServiceImpl()
).build();
