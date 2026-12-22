import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { MessageBubble } from '../components/chat/MessageBubble.jsx';
import { GroupCreateModal } from '../components/modals/GroupCreateModal.jsx';

describe('Chat Components Tests', () => {
  it('should render MessageBubble with edited badge, pinned banner, and reaction counts', () => {
    const mockMsg = {
      _id: 'msg_1',
      content: 'Hello Karya Chat!',
      type: 'text',
      isPinned: true,
      isEdited: true,
      deliveryStatus: 'read',
      createdAt: new Date().toISOString(),
      senderId: { _id: 'u1', displayName: 'Alice' },
      reactions: [
        { userId: 'u1', emoji: '❤️' },
        { userId: 'u2', emoji: '❤️' },
      ],
    };

    const onReact = vi.fn();
    render(
      <MessageBubble
        msg={mockMsg}
        isOwn={true}
        isGroup={false}
        currentUserId="u1"
        onReact={onReact}
        onReply={vi.fn()}
        onPin={vi.fn()}
        onDelete={vi.fn()}
        onEdit={vi.fn()}
        onForward={vi.fn()}
        onOpenMedia={vi.fn()}
      />
    );

    expect(screen.getByText('Hello Karya Chat!')).toBeInTheDocument();
    expect(screen.getByText('PINNED MESSAGE')).toBeInTheDocument();
    expect(screen.getByText('edited')).toBeInTheDocument();
    expect(screen.getByText('2')).toBeInTheDocument();

    fireEvent.click(screen.getByTitle('2 reactions'));
    expect(onReact).toHaveBeenCalledWith('msg_1', '❤️');
  });

  it('should render GroupCreateModal when open', () => {
    render(
      <GroupCreateModal
        isOpen={true}
        onClose={vi.fn()}
        onGroupCreated={vi.fn()}
      />
    );

    expect(screen.getByRole('heading', { name: /create new group/i })).toBeInTheDocument();
    expect(screen.getByPlaceholderText(/design & engineering/i)).toBeInTheDocument();
  });
});
