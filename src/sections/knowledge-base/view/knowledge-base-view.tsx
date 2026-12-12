import { useParams } from 'react-router';
import { lazy, Suspense, useState, useEffect } from 'react';

import Box from '@mui/material/Box';
import Alert from '@mui/material/Alert';
import Button from '@mui/material/Button';
import Skeleton from '@mui/material/Skeleton';
import Typography from '@mui/material/Typography';

import { paths } from 'src/routes/paths';
import { RouterLink } from 'src/routes/components';

import { DashboardContent } from 'src/layouts/dashboard';

import { KnowledgeOverview } from '../knowledge-overview';
import { KnowledgeMajorOverview } from '../knowledge-major-overview';
import { findKnowledgeMajor, findKnowledgeTopic } from '../content/knowledge-catalog';

import type { KnowledgeMajor } from '../types';
import type { KnowledgeMajorEntry } from '../content/knowledge-catalog';

const KnowledgeTopicArticle = lazy(() =>
  import('../knowledge-topic-article').then((module) => ({ default: module.KnowledgeTopicArticle }))
);

function TopicLoading() {
  return <Skeleton aria-label="正在加载专题" variant="rounded" height={240} />;
}

function KnowledgeNotFound({ majorSlug }: { majorSlug?: string }) {
  return (
    <DashboardContent maxWidth="xl">
      <Box sx={{ maxWidth: 720 }}>
        <Typography component="h1" variant="h3" sx={{ mb: 2 }}>
          未找到这个知识页面
        </Typography>
        <Alert severity="info" sx={{ mb: 3 }}>
          该地址不存在，或对应小专题尚未完成专业校对和发布。
        </Alert>
        <Button
          component={RouterLink}
          href={majorSlug ? paths.knowledge.major(majorSlug) : paths.knowledge.root}
          variant="contained"
        >
          {majorSlug ? '返回大专题' : '返回知识库'}
        </Button>
      </Box>
    </DashboardContent>
  );
}

function KnowledgeMajorRoute({
  entry,
  topicSlug,
}: {
  entry: KnowledgeMajorEntry;
  topicSlug?: string;
}) {
  const [major, setMajor] = useState<KnowledgeMajor | null>(null);
  const [failed, setFailed] = useState(false);
  const [retry, setRetry] = useState(0);

  useEffect(() => {
    let active = true;
    entry.loadTopics().then(
      (topics) => {
        if (active) setMajor({ ...entry, topics });
      },
      () => {
        if (active) setFailed(true);
      }
    );
    return () => {
      active = false;
    };
  }, [entry, retry]);

  if (failed) {
    return (
      <DashboardContent>
        <Alert
          severity="error"
          action={
            <Button
              color="inherit"
              onClick={() => {
                setFailed(false);
                setRetry((n) => n + 1);
              }}
            >
              重试
            </Button>
          }
        >
          专题目录加载失败
        </Alert>
      </DashboardContent>
    );
  }
  if (!major)
    return (
      <DashboardContent>
        <TopicLoading />
      </DashboardContent>
    );
  if (!topicSlug) return <KnowledgeMajorOverview major={major} />;

  const topic = findKnowledgeTopic(major, topicSlug);
  if (!topic) return <KnowledgeNotFound majorSlug={major.slug} />;

  return (
    <DashboardContent maxWidth="xl">
      <Suspense fallback={<TopicLoading />}>
        <KnowledgeTopicArticle key={topic.slug} major={major} topic={topic} />
      </Suspense>
    </DashboardContent>
  );
}

export function KnowledgeBaseView() {
  const { majorSlug, topicSlug } = useParams<{ majorSlug?: string; topicSlug?: string }>();
  if (!majorSlug) return <KnowledgeOverview />;
  const entry = findKnowledgeMajor(majorSlug);
  if (!entry) return <KnowledgeNotFound />;

  return <KnowledgeMajorRoute key={entry.slug} entry={entry} topicSlug={topicSlug} />;
}
