import { useState } from 'react';
import { errorKey } from '@/features/auth/errors';
import { pickPhoto } from '@/features/media/pick-photo';
import { type PollDraft, postProblem } from './logic';
import { type NewPost, useCreatePost } from './queries';
import { pickVideo } from '@/features/media/pick-video';

/** A post while it is being written, wherever that happens: the full page or a circle's noticeboard. */
export function usePostDraft(onPosted: () => void) {
  const create = useCreatePost();
  const [body, setBody] = useState('');
  const [image, setImage] = useState<NewPost['image']>(null);
  const [video, setVideo] = useState<NewPost['video']>(null);
  const [poll, setPoll] = useState<PollDraft | null>(null);
  const [isAnonymous, setAnonymous] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  /** Whatever was wrong is no longer known to be wrong once something changes. */
  const edit =
    <V>(set: (value: V) => void) =>
    (value: V) => {
      set(value);
      setProblem(null);
    };

  /** One picture or one video: choosing the one lets go of the other. */
  async function choose(kind: 'picture' | 'video') {
    try {
      const picture = kind === 'picture' ? await pickPhoto([4, 3]) : null;
      const clip = kind === 'video' ? await pickVideo() : null;
      if (!picture && !clip) return;
      setImage(picture);
      setVideo(clip);
      setProblem(null);
    } catch (e) {
      setProblem(errorKey(e));
    }
  }

  function submit(target: Pick<NewPost, 'circleId' | 'isGlobal'>) {
    const wrong = postProblem({ body, hasMedia: image !== null || video !== null, poll });
    setProblem(wrong);
    if (wrong) return;
    create.mutate(
      { body, image, video, poll, isAnonymous, ...target },
      { onSuccess: onPosted, onError: (e) => setProblem(errorKey(e)) },
    );
  }

  return {
    body,
    image,
    video,
    poll,
    isAnonymous,
    /** An i18n key. */
    problem,
    sending: create.isPending,
    /** Nothing to post yet. */
    isEmpty: !body.trim() && !image && !video && !poll,
    setBody: edit(setBody),
    setPoll: edit(setPoll),
    setAnonymous,
    choose,
    dropMedia: () => {
      setImage(null);
      setVideo(null);
    },
    submit,
  };
}

export type PostDraft = ReturnType<typeof usePostDraft>;
