import List from '@mui/material/List';
import ListItem from '@mui/material/ListItem';
import ListItemButton from '@mui/material/ListItemButton';
import ListItemText from '@mui/material/ListItemText';
import Box from '@mui/material/Box';
import Typography from '@mui/material/Typography';
import AddIcon from '@mui/icons-material/Add';
import ClearIcon from '@mui/icons-material/Clear';
import IconButton from '@mui/material/IconButton';
import axios from 'axios';


const Sidebar = ({ selectedItem, 
    topics,
    handleActiveFlag,
    reloadTopics
 }: any) => {


    const handleNewChat = () => {
        axios.post(`http://localhost:8000/add-new`, )
            .then((res) => {
                handleActiveFlag(res.data.sessionId, res.data.topic);
                reloadTopics();
            })
            .finally(() => {
                console.log("Request completed")
            })
    }

    const clearChat = (sessionId: string) => {
        axios.post(`http://localhost:8000/delete-chat`, { "chat_id": sessionId })
        .then(() => { reloadTopics(); })
    }

    return(
        <>
            <Box sx={{ width: '20%', 
                flexShrink: 0, 
                borderRight: '1px solid #e0e0e0', 
                minHeight: '100vh', 
                margin: '20px' }}
            >
                <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                    <Typography sx={{ color: 'text.primary' }}>CHATS</Typography>
                    <IconButton color="primary" onClick={handleNewChat} aria-label="new chat">
                        <AddIcon />
                    </IconButton>
                </Box>
                <List>
                    {topics?.map((element: any, index: number) => (
                        <ListItem key={index} >
                            <ListItemButton
                                selected={selectedItem === element.sessionId}
                                onClick={() => handleActiveFlag(element.sessionId, element.topic)}>
                                
                                {/* {selectedTopic && index === 0 ? 
                                    <ListItemText primary={selectedTopic} /> :
                                    <> */}
                                        <ListItemText primary={element.topic} />
                                        <IconButton color="primary" 
                                            onClick={(e) => {
                                                e.stopPropagation();
                                                clearChat(element.sessionId);
                                            }}
                                            aria-label="new chat">
                                            <ClearIcon />
                                        </IconButton>
                                    {/* </>
                                } */}
                            </ListItemButton>
                        </ListItem>
                    ))}
                </List>
            </Box>
        </>
    )
}

export default Sidebar;
