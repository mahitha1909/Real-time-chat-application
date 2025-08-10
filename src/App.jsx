import React, { useEffect, useRef, useState } from 'react';
import { io } from 'socket.io-client';
import './App.css';


// Use Vite env var if present, otherwise fallback to localhost
const SOCKET_URL = import.meta.env.VITE_SOCKET_URL || 'http://localhost:5000';

export default function App() {
  const [username, setUsername] = useState('');
  const [roomId, setRoomId] = useState('general');
  const [connected, setConnected] = useState(false);
  const [message, setMessage] = useState('');
  const [messages, setMessages] = useState([]);
  const [users, setUsers] = useState([]);
  const [typingUsers, setTypingUsers] = useState([]);
  const socketRef = useRef(null);
  const messagesEndRef = useRef(null);
  const typingTimeouts = useRef({});
  const typingTimer = useRef(null);

  useEffect(() => {
    return () => {
      if (socketRef.current) socketRef.current.disconnect();
    };
  }, []);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, typingUsers]);

  const connect = () => {
    if (!username.trim()) return alert('Enter a username');
    const socket = io(SOCKET_URL, { transports: ['websocket', 'polling'] });
    socketRef.current = socket;

    socket.on('connect', () => {
      setConnected(true);
      socket.emit('join_room', { roomId, username }, (res) => {});
    });

    socket.on('load_messages', (msgs) => setMessages(msgs || []));

    socket.on('receive_message', (msg) => {
      setMessages((m) => [...m, msg]);
    });

    socket.on('receive_system_message', (txt) => {
      setMessages((m) => [...m, { id: 'sys-' + Date.now(), username: 'System', message: txt, createdAt: new Date().toISOString() }]);
    });

    socket.on('room_users', ({ users }) => setUsers(users || []));

    socket.on('user_typing', ({ username: u }) => {
      setTypingUsers((prev) => {
        if (prev.includes(u)) return prev;
        return [...prev, u];
      });
      clearTimeout(typingTimeouts.current[u]);
      typingTimeouts.current[u] = setTimeout(() => {
        setTypingUsers((prev) => prev.filter(x => x !== u));
      }, 3000);
    });

    socket.on('user_stop_typing', ({ username: u }) => {
      setTypingUsers((prev) => prev.filter(x => x !== u));
    });

    socket.on('disconnect', () => {
      setConnected(false);
      setUsers([]);
    });
  };

  const sendMessage = () => {
    if (!message.trim()) return;
    if (socketRef.current) {
      socketRef.current.emit('send_message', { roomId, message });
      socketRef.current.emit('stop_typing', { roomId });
    }
    setMessage('');
  };

  const handleTyping = (val) => {
    setMessage(val);
    if (!socketRef.current) return;
    socketRef.current.emit('typing', { roomId });
    clearTimeout(typingTimer.current);
    typingTimer.current = setTimeout(() => {
      if (socketRef.current) socketRef.current.emit('stop_typing', { roomId });
    }, 700);
  };

  const leave = () => {
    if (socketRef.current) {
      socketRef.current.emit('leave_room', { roomId });
      socketRef.current.disconnect();
      socketRef.current = null;
    }
    setConnected(false);
    setUsers([]);
    setMessages([]);
  };

  return (
    <div style={{ minHeight: '100vh', padding: 20, fontFamily: 'Arial, Helvetica, sans-serif' }}>
      <div style={{ maxWidth: 1000, margin: '0 auto', display: 'flex', boxShadow: '0 2px 10px rgba(0,0,0,0.1)' }}>
        <div style={{ flex: 2, padding: 20, background: 'white' }}>
          {!connected ? (
            <div>
              <h2>Join a Room</h2>
              <div style={{ marginTop: 8 }}>
                <input placeholder="Your name" value={username} onChange={e => setUsername(e.target.value)} style={{ width: '100%', padding: 8, marginBottom: 8 }} />
                <input placeholder="Room id (e.g. general)" value={roomId} onChange={e => setRoomId(e.target.value)} style={{ width: '100%', padding: 8, marginBottom: 8 }} />
                <div>
                  <button onClick={connect} style={{ padding: '8px 12px' }}>Connect</button>
                </div>
              </div>
            </div>
          ) : (
            <>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <div>
                  <h3>Room: {roomId}</h3>
                  <p style={{ marginTop: 4, color: '#666' }}>Logged in as {username}</p>
                </div>
                <div>
                  <button onClick={leave}>Leave</button>
                </div>
              </div>

              <div style={{ height: 360, overflowY: 'auto', padding: 10, border: '1px solid #eee', marginTop: 12 }}>
                {messages.map(m => (
                  <div key={m.id} style={{ marginBottom: 10, textAlign: m.username === username ? 'right' : 'left' }}>
                    <div style={{ fontSize: 12, color: '#999' }}>{m.username} • {new Date(m.createdAt).toLocaleTimeString()}</div>
                    <div style={{ display: 'inline-block', padding: 8, borderRadius: 6, background: m.username === username ? '#e6f0ff' : '#f5f5f5', marginTop: 4 }}>{m.message}</div>
                  </div>
                ))}
                <div ref={messagesEndRef} />
              </div>

              <div style={{ marginTop: 12 }}>
                <div style={{ height: 20, color: '#666' }}>{typingUsers.length > 0 && (<span>{typingUsers.join(', ')} typing...</span>)}</div>
                <div style={{ display: 'flex', gap: 8, marginTop: 8 }}>
                  <input value={message} onChange={e => handleTyping(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') sendMessage(); }} placeholder="Type a message" style={{ flex: 1, padding: 8 }} />
                  <button onClick={sendMessage} style={{ padding: '8px 12px' }}>Send</button>
                </div>
              </div>
            </>
          )}
        </div>

        <div style={{ width: 260, borderLeft: '1px solid #eee', padding: 20, background: '#fafafa' }}>
          <h4>Users in room</h4>
          <ul style={{ paddingLeft: 16 }}>
            {users.map((u, idx) => (
              <li key={idx}>{u}</li>
            ))}
            {users.length === 0 && <li style={{ color: '#999' }}>No one here yet</li>}
          </ul>

          <div style={{ marginTop: 20 }}>
            <h5>Tips</h5>
            <p style={{ color: '#666' }}>This demo uses in-memory storage. For production, use a DB and authentication. The smoke-test script can be found at <code>server/test/smoke-test.js</code>.</p>
          </div>
        </div>
      </div>
    </div>
  );
}