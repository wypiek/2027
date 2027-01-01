create table users (
  id          text primary key,
  username    text not null unique check (username = lower(username)),
  name        text not null,
  bio         text not null default '',
  status      text not null default '',
  face        jsonb not null,
  photo_id    text,
  password    text not null,
  role        text not null default 'member' check (role in ('member', 'admin')),
  settings    jsonb not null default '{}',
  activity_read_at timestamptz not null default now(),
  created_at  timestamptz not null default now()
);

create table sessions (
  id          text primary key, -- sha256 of the cookie, so a leaked table signs nobody in
  user_id     text not null references users on delete cascade,
  agent       text not null default '',
  created_at  timestamptz not null default now(),
  seen_at     timestamptz not null default now(),
  expires_at  timestamptz not null
);
create index on sessions (user_id);

create table media (
  id          text primary key,
  owner_id    text not null references users on delete cascade,
  kind        text not null check (kind in ('image', 'audio')),
  ext         text not null,
  width       int,
  height      int,
  color       text,
  duration    real,
  peaks       jsonb,
  created_at  timestamptz not null default now()
);
create index on media (owner_id);
alter table users add foreign key (photo_id) references media on delete set null;

-- One row per pair, smaller id first.
create table friendships (
  a           text not null references users on delete cascade,
  b           text not null references users on delete cascade,
  asked_by    text not null references users on delete cascade,
  created_at  timestamptz not null default now(),
  accepted_at timestamptz,
  primary key (a, b),
  check (a < b)
);
create index on friendships (b);

create table blocks (
  user_id     text not null references users on delete cascade,
  blocked_id  text not null references users on delete cascade,
  created_at  timestamptz not null default now(),
  primary key (user_id, blocked_id)
);
create index on blocks (blocked_id);

create table posts (
  id          text primary key,
  author_id   text not null references users on delete cascade,
  kind        text not null check (kind in ('photo', 'words', 'voice', 'poll')),
  day         date not null,
  body        text not null default '',
  tone        text not null,
  media_ids   text[] not null default '{}',
  audience    text not null check (audience in ('friends', 'everyone')),
  place       text,
  lat         double precision,
  lng         double precision,
  options     jsonb,
  opens_at    timestamptz,
  opened      boolean not null default true,
  created_at  timestamptz not null default now()
);
create index on posts (day, created_at);
create index on posts (author_id, day);
create index on posts (opens_at) where not opened;

create table stickers (
  id          text primary key,
  post_id     text not null references posts on delete cascade,
  user_id     text not null references users on delete cascade,
  sticker     text not null,
  x           real not null,
  y           real not null,
  turn        real not null,
  size        real not null,
  created_at  timestamptz not null default now()
);
create index on stickers (post_id);
create index on stickers (user_id);

create table comments (
  id          text primary key,
  post_id     text not null references posts on delete cascade,
  author_id   text not null references users on delete cascade,
  body        text not null,
  created_at  timestamptz not null default now()
);
create index on comments (post_id, created_at);

create table votes (
  post_id     text not null references posts on delete cascade,
  user_id     text not null references users on delete cascade,
  choice      int not null,
  primary key (post_id, user_id)
);

create table chats (
  id          text primary key,
  is_group    boolean not null,
  title       text not null default '',
  -- "a:b" for a pair, so two people can never end up with two chats.
  pair        text unique,
  created_at  timestamptz not null default now(),
  last_at     timestamptz not null default now()
);

create table chat_people (
  chat_id     text not null references chats on delete cascade,
  user_id     text not null references users on delete cascade,
  read_at     timestamptz not null default now(),
  muted       boolean not null default false,
  joined_at   timestamptz not null default now(),
  primary key (chat_id, user_id)
);
create index on chat_people (user_id);

create table messages (
  id          text primary key,
  chat_id     text not null references chats on delete cascade,
  author_id   text not null references users on delete cascade,
  kind        text not null check (kind in ('text', 'photo', 'voice', 'post', 'boop', 'note')),
  body        text not null default '',
  media_id    text references media on delete set null,
  post_id     text references posts on delete set null,
  reply_to    text references messages on delete set null,
  removed     boolean not null default false,
  created_at  timestamptz not null default now()
);
create index on messages (chat_id, created_at desc);

create table message_reactions (
  message_id  text not null references messages on delete cascade,
  user_id     text not null references users on delete cascade,
  emoji       text not null,
  primary key (message_id, user_id, emoji)
);

create table spots (
  user_id     text primary key references users on delete cascade,
  lat         double precision not null,
  lng         double precision not null,
  battery     real,
  charging    boolean not null default false,
  since       timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

create table activity (
  id          text primary key,
  user_id     text not null references users on delete cascade,
  actor_id    text references users on delete cascade,
  kind        text not null,
  post_id     text references posts on delete cascade,
  detail      text not null default '',
  created_at  timestamptz not null default now()
);
create index on activity (user_id, created_at desc);

create table reports (
  id          text primary key,
  by_id       text not null references users on delete cascade,
  about_id    text references users on delete cascade,
  post_id     text references posts on delete cascade,
  reason      text not null,
  note        text not null default '',
  closed_at   timestamptz,
  created_at  timestamptz not null default now()
);

create table push_targets (
  endpoint    text primary key,
  user_id     text not null references users on delete cascade,
  keys        jsonb not null,
  created_at  timestamptz not null default now()
);
create index on push_targets (user_id);

create table config (
  key         text primary key,
  value       jsonb not null
);

create function are_friends(x text, y text) returns boolean language sql stable as $$
  select exists (select 1 from friendships where a = least(x, y) and b = greatest(x, y) and accepted_at is not null)
$$;
create function are_apart(x text, y text) returns boolean language sql stable as $$
  select exists (select 1 from blocks where (user_id = x and blocked_id = y) or (user_id = y and blocked_id = x))
$$;
-- The one rule for who sees a post. A capsule follows it too; what it holds is withheld until it opens.
create function may_see(viewer text, author text, audience text) returns boolean language sql stable as $$
  select viewer = author or ((audience = 'everyone' or are_friends(viewer, author)) and not are_apart(viewer, author))
$$;
