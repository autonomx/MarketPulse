import { useMutation, useQuery, useQueryClient, type QueryClient } from '@tanstack/react-query';
import { ApiError } from '../../../api/errors';
import { uploadBinary } from '../../../api/transport';
import { rpgTitleClient, type RpgScenePicture, type RpgTitleCard } from '../api/rpgTitleClient';
import { rpgPlayerMessage } from '../rpgPlayerMessage';
import { rasterize } from '../sceneArt/rasterize';
import { guideDrawings } from '../sceneArt/scenePictures';
import { pictureKeyOf, sceneViewOf, type SceneView } from '../sceneArt/sceneView';

/** The painting's size, and the guide's (`session/title/pictures.py`). */
const [WIDTH, HEIGHT] = [1344, 768];
const ASKED_EVERY_MS = 3_000;

const pictureQueryKey = (campaignId: string, key: string) => ['feature', 'rpg', 'scene-picture', campaignId, key];
const isUnderWay = (picture: RpgScenePicture | undefined) => picture?.state === 'queued' || picture?.state === 'painting';

/** The drawn place as the painter's guide: the asset it was uploaded as. */
async function uploadGuide(view: SceneView): Promise<string> {
  const image = await rasterize(guideDrawings(view), { width: WIDTH, height: HEIGHT, type: 'image/png' });
  const uploaded = await uploadBinary<{ asset: { id: string } }>('/api/image-generation/references', image, {
    contentType: 'image/png', query: { filename: 'scene-guide.png' },
  });
  return uploaded.asset.id;
}

/** How often a world was entered: a press of *Paint* from before that is given up wherever it has got to. */
let entered = 0;

const isSceneChanged = (error: unknown) => error instanceof ApiError && error.status === 409 && error.body.includes('scene_changed');

/**
 * The painting of the place in front (opening-screen.md, 2.6). It is asked about only once somebody looks at the panel
 * or a painting is on its way; until then the card says which there is.
 */
export function useScenePicture(card: RpgTitleCard | undefined, { isLookedAt, onSceneChanged }: { isLookedAt: boolean; onSceneChanged: () => void }) {
  const queryClient = useQueryClient();
  const campaignId = card?.id ?? '';
  const view = card ? sceneViewOf(card) : undefined;
  const key = view ? pictureKeyOf(view) : '';
  const queryKey = pictureQueryKey(campaignId, key);
  const picture = useQuery({
    queryKey,
    queryFn: () => rpgTitleClient.picture(campaignId, key),
    // What was heard once is asked again on coming back: the picture may have been finished meanwhile.
    enabled: Boolean(card?.can_paint && (isLookedAt || card.painting || queryClient.getQueryData(queryKey))),
    staleTime: 0,
    refetchInterval: (query) => (isUnderWay(query.state.data) ? ASKED_EVERY_MS : false),
    retry: false,
  });
  // Another campaign may be in front when the answer comes, so each press says whose scene it was for.
  const keep = (answer: RpgScenePicture, asked: { campaignId: string }) =>
    queryClient.setQueryData(pictureQueryKey(asked.campaignId, answer.key), answer);
  const paint = useMutation({
    mutationFn: async (asked: { campaignId: string; view: SceneView }) => {
      const pressedAt = entered;
      const guide = await uploadGuide(asked.view);
      if (entered !== pressedAt) return null;
      const answer = await rpgTitleClient.paint(asked.campaignId, pictureKeyOf(asked.view), guide);
      return entered === pressedAt ? answer : rpgTitleClient.removePicture(asked.campaignId, answer.key, true);
    },
    onSuccess: (answer, asked) => { if (answer) keep(answer, asked); },
    onError: (error) => { if (isSceneChanged(error)) onSceneChanged(); },
  });
  const remove = useMutation({
    mutationFn: (asked: { campaignId: string; key: string }) => rpgTitleClient.removePicture(asked.campaignId, asked.key),
    onSuccess: keep,
  });
  const [painting, removing] = [paint, remove].map((press) => (press.variables?.campaignId === campaignId ? press : undefined));
  const problem = painting?.error ?? removing?.error ?? picture.error;
  return {
    /** The painting shown behind the title: what the server last said, else what the card came with. */
    asset: picture.data?.picture ?? card?.picture ?? '',
    canPaint: Boolean(card?.can_paint),
    state: picture.data?.state,
    reason: picture.data?.reason ?? '',
    problem: problem ? rpgPlayerMessage(problem, 'The picture could not be reached.') : '',
    isBusy: Boolean(painting?.isPending || removing?.isPending),
    paint: () => { remove.reset(); if (view) paint.mutate({ campaignId, view }); },
    remove: () => { paint.reset(); remove.mutate({ campaignId, key }); },
  };
}

export type ScenePictureState = ReturnType<typeof useScenePicture>;

/** Entering a world: a picture that hasn't been begun is given up, so that no image model loads during play. */
export function stopWaitingPictures(queryClient: QueryClient, cards: readonly RpgTitleCard[]) {
  entered += 1;
  for (const card of cards) {
    const key = pictureKeyOf(sceneViewOf(card));
    const queryKey = pictureQueryKey(card.id, key);
    const known = queryClient.getQueryData<RpgScenePicture>(queryKey);
    if (!(known ? isUnderWay(known) : card.painting)) continue;
    void rpgTitleClient.removePicture(card.id, key, true)
      .then((answer) => queryClient.setQueryData(queryKey, answer), () => undefined);
  }
}
